/* Finds references inside an analysis that point to nothing, or to more than one record.
   Missing or empty information is not an error here: only a reference that cannot be followed is. */

import { checkBiopoliticalReferences } from "../biopolitics-references.js";
import { validateStrategicSemantics } from "../strategic-integrity.js";
import { canonicalAnalysis, connectionRecords, evidenceRecords, importedSource } from "./mvp-parser.js";

const isRecord = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const clean = (value) => String(value ?? "").trim();
const isLinkEnd = (path) => /^\/(?:links|connections)\/\d+\/(?:from|to)$/.test(path);

// AI replies can hold null entries in a list. They carry no reference, and the validators expect records.
const withoutNulls = (value) => {
  if (Array.isArray(value)) return value.filter((item) => item !== null && item !== undefined).map(withoutNulls);
  return isRecord(value)
    ? Object.fromEntries(Object.entries(value).map(([key, item]) => [key, withoutNulls(item)]))
    : value;
};

// Claims without a source where their format requires one. Compact and incomplete files are exported in
// the compact format, which cannot mark a hypothesis, so every claim there needs a source.
// Full-format records are checked only where their contract has a source field.
export function unsourcedClaims(analysis) {
  if (!analysis) return [];
  const raw = importedSource(analysis);
  const found = [];
  const seen = new Set();
  const add = (item, path) => {
    if (!isRecord(item)) return;
    const id = clean(item.id);
    if (seen.has(id || path)) return;
    seen.add(id || path);
    const title = [item.title, item.mode, item.level, item.criterion, item.axis, item.claim, item.explanation, item.description]
      .find((value) => typeof value === "string" && value.trim() || isRecord(value)) ?? path;
    found.push({ path, id, title });
  };
  const list = (items, path, field, predicate = () => true) => {
    if (!Array.isArray(items)) return;
    items.forEach((item, index) => {
      if (isRecord(item) && predicate(item) && (!Array.isArray(item[field]) || !item[field].length)) add(item, `${path}/${index}`);
    });
  };
  if (!canonicalAnalysis(analysis)) {
    const layers = Array.isArray(analysis.layers) ? analysis.layers : [];
    layers.forEach((layer, i) => list(layer?.records, `/layers/${i}/records`, "refs"));
    // With no readable record, no source supports the main finding the report still shows.
    if (!layers.some((layer) => Array.isArray(layer?.records) && layer.records.some(isRecord))) {
      add({ title: analysis.subject?.thesis || analysis.subject?.title }, "/layers");
    }
  }
  if (!raw || Array.isArray(raw.layers)) return found;
  if (analysis.analysis_lens === "biopolitical") {
    list(raw.mechanisms?.power_modes, "/mechanisms/power_modes", "evidence_ids");
    list(raw.distribution?.inequality_dimensions, "/distribution/inequality_dimensions", "evidence_ids");
    list(raw.international_comparison, "/international_comparison", "evidence_ids");
    const decisive = (item) => ["present", "absent"].includes(item.status);
    list(raw.capture_levels, "/capture_levels", "evidence_ids", decisive);
    list(raw.intervention_assessment?.capture_assessment?.criteria, "/intervention_assessment/capture_assessment/criteria", "evidence_ids", decisive);
    list(raw.competing_explanations, "/competing_explanations", "supporting_evidence_ids", (item) => item.evidentiary_status === "supported");
  } else {
    const walk = (value, path) => {
      if (Array.isArray(value)) return value.forEach((item, i) => walk(item, `${path}/${i}`));
      if (!isRecord(value)) return;
      if (["refs", "evidence_ids"].some((key) => Array.isArray(value[key]) && !value[key].length)) add(value, path);
      Object.entries(value).forEach(([key, item]) => walk(item, `${path}/${key}`));
    };
    walk(raw, "");
  }
  return found;
}

// Checks every reference type the lens contract defines, on the document as it was imported.
function contractIssues(analysis, raw, isCanonical, resolves) {
  const document = isCanonical ? raw : {
    ...withoutNulls(raw),
    evidence: { items: analysis.evidence.map(({ id }) => ({ id })) },
  };
  const found = analysis.analysis_lens === "biopolitical"
    ? checkBiopoliticalReferences(document).issues
    : validateStrategicSemantics(document).errors;
  return found
    .map(({ code, path, id, reference }) => ({ code, path, reference: clean(reference ?? id), known: code !== "BROKEN_REFERENCE" }))
    // An incomplete reply may omit IDs or sections; the parser then supplies IDs the references can use.
    .filter(({ path, reference, known }) => isCanonical || known ||
      (reference ? !resolves(reference) || !isLinkEnd(path) && hasId(document, reference) : isLinkEnd(path)))
    .map(({ code, path, reference }) => ({ code, path, reference }));
}

// True when the document itself defines this ID, so a reference to it was rejected for its record type.
function hasId(value, id) {
  if (Array.isArray(value)) return value.some((item) => hasId(item, id));
  return isRecord(value) && (clean(value.id) === id || Object.values(value).some((item) => hasId(item, id)));
}

// `missingSources` are cited source IDs the gate already counts, so they are not reported twice.
export function structuralIssues(analysis, missingSources = []) {
  const recordIds = new Map();
  for (const layer of analysis.layers || []) {
    for (const record of layer.records || []) {
      const id = clean(record.id);
      recordIds.set(id, (recordIds.get(id) || 0) + 1);
    }
  }
  const otherIds = new Set([
    ...(analysis.layers || []).map((layer) => layer.id),
    ...(analysis.evidence || []).map((item) => item.id),
    ...(analysis.otherRecords || []).map((record) => record.id),
  ].map(clean));
  const resolves = (id) => recordIds.has(id) || otherIds.has(id);

  const issues = [];
  const raw = importedSource(analysis);
  const isCanonical = Boolean(canonicalAnalysis(analysis));
  if (raw && (isCanonical || !Array.isArray(raw.layers))) {
    try {
      issues.push(...contractIssues(analysis, raw, isCanonical, resolves));
    } catch {
      // A document that cannot be checked must not pass.
      issues.push({ code: "REFERENCES_UNREADABLE", path: "/", reference: "" });
    }
  }
  if (raw && !isCanonical) {
    const sourceIds = new Set();
    evidenceRecords(raw).forEach((item, index) => {
      const id = clean(item.id);
      if (id && sourceIds.has(id)) {
        issues.push({ code: "DUPLICATE_GLOBAL_ID", path: `/sources/${index}/id`, reference: id });
      }
      sourceIds.add(id);
    });
    // Only IDs the file supplies: the parser may give the same ID to records that have none.
    const usedIds = new Set(sourceIds);
    (Array.isArray(raw.layers) ? raw.layers : []).forEach((layer, i) => {
      (Array.isArray(layer?.records) ? layer.records : []).forEach((record, j) => {
        const id = isRecord(record) ? clean(record.id) : "";
        if (!id) return;
        if (usedIds.has(id)) issues.push({ code: "DUPLICATE_GLOBAL_ID", path: `/layers/${i}/records/${j}/id`, reference: id });
        usedIds.add(id);
      });
    });
    connectionRecords(raw).forEach((item, index) => {
      for (const end of ["from", "to"]) {
        if (isRecord(item) && !clean(item[end])) {
          issues.push({ code: "BROKEN_REFERENCE", path: `/connections/${index}/${end}`, reference: "" });
        }
      }
    });
  }
  (analysis.connections || []).forEach((connection, index) => {
    for (const end of ["from", "to"]) {
      const id = clean(connection[end]);
      const path = `/connections/${index}/${end}`;
      if (!resolves(id)) issues.push({ code: "BROKEN_REFERENCE", path, reference: id });
      else if (recordIds.get(id) > 1) issues.push({ code: "DUPLICATE_GLOBAL_ID", path, reference: id });
    }
  });

  const counted = new Set(missingSources);
  const seen = new Set();
  return issues.filter(({ code, path, reference }) => {
    if (counted.has(reference) && !isLinkEnd(path)) return false;
    // The same link can be found in the imported file and in the view built from it.
    const key = isLinkEnd(path) ? `${code}:link:${reference || path.replace(/^\/\w+/, "")}` : `${code}:${path}`;
    return !seen.has(key) && seen.add(key);
  });
}

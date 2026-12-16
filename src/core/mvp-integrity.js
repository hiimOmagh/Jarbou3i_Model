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

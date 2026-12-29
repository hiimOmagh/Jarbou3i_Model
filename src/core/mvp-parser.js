/* Tolerant JSON extraction and dual-lens normalization for v11 (0.1.0). */

import { strategicSchemaValidators } from "../strategic-schema-validator.js";
import { biopoliticsSchemaValidators } from "../biopolitics-schema-validator.js";

export const WORKBENCH_ANALYSIS_ARTIFACT = "jarbou3i-workbench-analysis";
// What was imported, kept beside the simplified view so its references can be checked later.
const importedSources = new WeakMap();
const canonicalAnalyses = new WeakSet();
const skippedImportSources = new WeakMap();
export const importedSource = (analysis) => importedSources.get(analysis);
export const canonicalAnalysis = (analysis) =>
  canonicalAnalyses.has(analysis) ? importedSources.get(analysis) : undefined;
export const skippedImportContent = (analysis) => skippedImportSources.get(analysis) || [];

const isRecord = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const array = (value) => Array.isArray(value) ? value : [];
const scalar = (value) => typeof value === "string" || typeof value === "number" ? String(value) : "";
const localized = (value) => isRecord(value)
  ? Object.fromEntries(["ar", "en", "fr"].map((lang) => [lang, scalar(value[lang])]))
  : scalar(value);
// Earlier exports wrote these sentences where the source gave no detail. They are not evidence.
const STOCK_EVIDENCE_TEXT = new Set([
  "AI-cited source", "Verify primary source directly.", "Check alternative interpretations.",
]);
const supplied = (value) => STOCK_EVIDENCE_TEXT.has(value) ? "" : localized(value);
const knownLens = (value) => value === "biopolitics" ? "biopolitical"
  : ["strategic", "biopolitical"].includes(value) ? value : "";
const knownLanguage = (value) => ["ar", "en", "fr"].includes(value) ? value : "";

export const LAYER_META = Object.freeze({
  strategic: [
    { id: "interests", num: 1, color: "var(--j-l1)", name: { ar: "المصالح", en: "Interests", fr: "Intérêts" } },
    { id: "actors", num: 2, color: "var(--j-l2)", name: { ar: "الفاعلون", en: "Actors", fr: "Acteurs" } },
    { id: "tools", num: 3, color: "var(--j-l3)", name: { ar: "الأدوات", en: "Tools", fr: "Outils" } },
    { id: "narrative", num: 4, color: "var(--j-l4)", name: { ar: "السردية", en: "Narrative", fr: "Récit" } },
    { id: "results", num: 5, color: "var(--j-l5)", name: { ar: "النتائج", en: "Results", fr: "Résultats" } },
    { id: "feedback", num: 6, color: "var(--j-l6)", name: { ar: "التغذية الراجعة", en: "Feedback", fr: "Rétroaction" } },
  ],
  biopolitical: [
    { id: "framing", num: 1, color: "var(--j-l1)", name: { ar: "السؤال والسياق", en: "Question & Context", fr: "Question & Contexte" } },
    { id: "functions", num: 2, color: "var(--j-l2)", name: { ar: "الوظائف البشرية", en: "Human Functions", fr: "Fonctions humaines" } },
    { id: "actors", num: 3, color: "var(--j-l3)", name: { ar: "الفاعلون والسكان", en: "Actors & Populations", fr: "Acteurs & Populations" } },
    { id: "mechanisms", num: 4, color: "var(--j-l4)", name: { ar: "الآليات والبنية", en: "Mechanisms & Infra", fr: "Mécanismes & Infra" } },
    { id: "meaning", num: 5, color: "var(--j-l5)", name: { ar: "المعنى والتصنيف", en: "Meaning & Class", fr: "Sens & Classement" } },
    { id: "capture", num: 6, color: "var(--j-l6)", name: { ar: "اختبار الاستحواذ", en: "Capture Test", fr: "Test de capture" } },
    { id: "distribution", num: 7, color: "var(--j-l7)", name: { ar: "التوزيع والآثار", en: "Distribution", fr: "Distribution" } },
    { id: "evidence", num: 8, color: "var(--j-l8)", name: { ar: "الأدلة والتفسيرات", en: "Evidence", fr: "Preuves" } },
    { id: "agency", num: 9, color: "var(--j-l9)", name: { ar: "الفاعلية والبدائل", en: "Agency & Exits", fr: "Agentivité & Issues" } },
  ],
});

function stripCommentsOutsideStrings(source) {
  let out = "";
  let inString = false;
  let escaped = false;
  for (let i = 0; i < source.length; i += 1) {
    const ch = source[i];
    if (inString) {
      out += ch;
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') {
      inString = true;
      out += ch;
      continue;
    }
    if (ch === "/" && source[i + 1] === "/") {
      while (i < source.length && source[i] !== "\n" && source[i] !== "\r") i += 1;
      out += "\n";
      continue;
    }
    if (ch === "/" && source[i + 1] === "*") {
      const end = source.indexOf("*/", i + 2);
      if (end !== -1) {
        i = end + 1;
        continue;
      }
    }
    out += ch;
  }
  return out;
}

function removeTrailingCommasOutsideStrings(source) {
  let out = "";
  let inString = false;
  let escaped = false;
  for (let i = 0; i < source.length; i += 1) {
    const ch = source[i];
    if (inString) {
      out += ch;
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') {
      inString = true;
      out += ch;
      continue;
    }
    if (ch === ",") {
      let k = i + 1;
      while (k < source.length && /\s/.test(source[k])) k += 1;
      if (source[k] === "}" || source[k] === "]") continue;
    }
    out += ch;
  }
  return out;
}

function countBracesOutsideStrings(source) {
  let opens = 0;
  let closes = 0;
  let inString = false;
  let escaped = false;
  for (let i = 0; i < source.length; i += 1) {
    const ch = source[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === "{") opens += 1;
    else if (ch === "}") closes += 1;
  }
  return { opens, closes, unclosedString: inString };
}

export function extractJsonTolerant(raw) {
  let s = String(raw || "").replace(/^\uFEFF/, "").trim();
  let repairs = 0;
  if (!s) return { ok: false, truncated: false, error: "Empty reply" };

  const outerFence = s.match(/^```(?:json)?[ \t]*\r?\n([\s\S]*)\r?\n```[ \t]*$/i);
  if (outerFence) {
    try {
      const data = JSON.parse(outerFence[1]);
      if (isRecord(data)) return { ok: true, data, repairs: 1 };
    } catch {
      // Try the tolerant path for malformed replies or multiple code blocks.
    }
  }
  const fences = [...s.matchAll(/```(?:json)?\s*([\s\S]*?)```/gi)];
  if (fences.length) {
    fences.sort((a, b) => b[1].length - a[1].length);
    s = fences[0][1].trim();
    repairs += 1;
  } else {
    const openFence = s.match(/```(?:json)?\s*([\s\S]*)$/i);
    if (openFence) {
      s = openFence[1].trim();
      repairs += 1;
    }
    const probableOpener = s.search(/\{\s*(?:"|\/\/|\/\*|})/);
    const idx = probableOpener < 0 ? s.indexOf("{") : probableOpener;
    if (idx > 0) {
      s = s.slice(idx);
      repairs += 1;
    }
  }

  const lastBrace = s.lastIndexOf("}");
  if (lastBrace !== -1 && lastBrace < s.length - 1) {
    const tail = s.slice(lastBrace + 1).trim();
    const braces = countBracesOutsideStrings(s);
    if (tail && braces.opens <= braces.closes) {
      s = s.slice(0, lastBrace + 1);
      repairs += 1;
    }
  }

  const noComments = stripCommentsOutsideStrings(s);
  if (noComments !== s) {
    s = noComments;
    repairs += 1;
  }
  const noTrailing = removeTrailingCommasOutsideStrings(s);
  if (noTrailing !== s) {
    s = noTrailing;
    repairs += 1;
  }

  try {
    const data = JSON.parse(s);
    if (!data || typeof data !== "object" || Array.isArray(data)) {
      return { ok: false, truncated: false, error: "Root JSON value must be an object" };
    }
    return { ok: true, data, repairs };
  } catch (err) {
    const { opens, closes, unclosedString } = countBracesOutsideStrings(s);
    const truncated = unclosedString || opens > closes || /end of JSON|unterminated/i.test(err.message);
    return { ok: false, truncated, error: err.message };
  }
}

function asRecords(arr, prefix) {
  return array(arr).filter(isRecord).map((r, idx) => ({
    id: scalar(r.id) || `${prefix}${idx + 1}`,
    title: localized(r.title || r.claim || r.name || r.label) || "Untitled claim",
    detail: localized(r.detail || r.description || r.summary || r.mechanism || r.argument),
    refs: evidenceRefs(r),
    meta: localized(r.meta) || (scalar(r.confidence) ? `Confidence: ${r.confidence}` : ""),
  }));
}

function evidenceRefs(record) {
  return [...new Set(Object.entries(record)
    .filter(([key]) => key === "refs" || key === "evidence_of_benefit" || /(?:^|_)evidence_ids?$/.test(key))
    .flatMap(([, value]) => Array.isArray(value) ? value : [value])
    .map(scalar).map((id) => id.trim()).filter(Boolean))];
}

function allEvidenceRefs(analysis) {
  const ids = new Set();
  const pending = [analysis];
  const visited = new WeakSet();
  while (pending.length) {
    const value = pending.pop();
    if (!value || typeof value !== "object" || visited.has(value)) continue;
    visited.add(value);
    if (Array.isArray(value)) {
      for (const item of value) pending.push(item);
    } else if (isRecord(value)) {
      for (const id of evidenceRefs(value)) ids.add(id);
      for (const [key, item] of Object.entries(value)) {
        if (key !== "sources" && key !== "evidence") pending.push(item);
      }
    }
  }
  return [...ids];
}

export function evidenceRecords(obj) {
  return (Array.isArray(obj.evidence)
    ? obj.evidence
    : Array.isArray(obj.evidence?.items)
      ? obj.evidence.items
      : array(obj.sources)).filter(isRecord);
}

export function connectionRecords(obj) {
  return Array.isArray(obj.connections) ? obj.connections : array(obj.links);
}

// Records a connection points to that have no place in the layers, such as scenarios or assumptions.
function recordsOutsideLayers(obj, ids) {
  const found = new Map();
  const pending = [obj];
  while (pending.length && found.size < ids.size) {
    const value = pending.pop();
    if (Array.isArray(value)) pending.push(...value);
    else if (isRecord(value)) {
      const id = scalar(value.id).trim();
      if (ids.has(id) && !found.has(id)) {
        found.set(id, { id, title: localized(value.title || value.claim || value.name || value.label || value.description) });
      }
      for (const [key, item] of Object.entries(value)) {
        if (!["audit", "connections", "links"].includes(key)) pending.push(item);
      }
    }
  }
  return [...found.values()];
}

function canonicalLayersFor(obj, lens) {
  if (lens === "strategic" && !Array.isArray(obj.layers)) {
    const keys = ["interests", "actors", "tools", "narrative", "results", "feedback"];
    const hasAny = keys.some((k) => Array.isArray(obj[k]));
    if (hasAny) {
      return keys.map((k) => ({ id: k, records: asRecords(obj[k], k[0].toUpperCase()) }));
    }
  }
  if (lens === "biopolitical" && !Array.isArray(obj.layers)) {
    const hasCanonicalBio = obj.framing || obj.human_functions || obj.power_map || obj.mechanisms;
    if (hasCanonicalBio) {
      const mapping = [
        ["framing", obj.framing?.contested_terms || obj.framing?.historical_formation || []],
        ["functions", obj.human_functions || []],
        ["actors", [...array(obj.power_map?.actors), ...array(obj.power_map?.affected_populations), ...array(obj.power_map?.institutions)]],
        ["mechanisms", [...array(obj.mechanisms?.instruments), ...array(obj.mechanisms?.infrastructures), ...array(obj.mechanisms?.political_economy)]],
        ["meaning", [...array(obj.meaning_systems?.norms), ...array(obj.meaning_systems?.classifications)]],
        ["capture", obj.intervention_assessment?.interventions || []],
        ["distribution", obj.distribution?.items || []],
        ["evidence", obj.explanations || []],
        ["agency", [...array(obj.resistance_agency?.items), ...array(obj.alternatives?.items)]],
      ];
      return mapping.map(([id, list]) => ({ id, records: asRecords(list, id[0].toUpperCase()) }));
    }
  }
  return Array.isArray(obj.layers) ? obj.layers : [];
}

export function normalizeAnalysis(raw, {
  defaultLens = "strategic",
  defaultLang = "ar",
  defaultTopic = "",
  sourceAccess = "none",
} = {}) {
  const obj = isRecord(raw?.result) && !raw.layers ? raw.result : isRecord(raw) ? raw : {};
  const detectedBio =
    obj.analysis_lens === "biopolitical" ||
    obj.analysis_lens === "biopolitics" ||
    obj.lens === "biopolitical" ||
    obj.lens === "biopolitics" ||
    obj.analysis_contract === "biopolitical-training-map-v2" ||
    Boolean(obj.human_functions || obj.power_map || obj.capture_levels) ||
    (Array.isArray(obj.layers) && obj.layers.length > 6);
  const lens = knownLens(obj.analysis_lens) || knownLens(obj.lens) ||
    (detectedBio ? "biopolitical" : knownLens(defaultLens) || "strategic");
  const metaLayers = LAYER_META[lens] || LAYER_META.strategic;
  const rawLayers = canonicalLayersFor(obj, lens);
  const rawLayerIds = rawLayers.map((layer) => scalar(layer?.id).trim());

  const selectedLayerIndexes = new Set();
  const selectedLayerIds = new Set();
  const layers = metaLayers.map((ml, idx) => {
    const positional = rawLayers[idx];
    const foundIndex = rawLayerIds.indexOf(ml.id);
    if (foundIndex >= 0) selectedLayerIds.add(ml.id);
    const fallbackIndex = foundIndex < 0 && !positional?.id && isRecord(positional) ? idx : -1;
    const selectedIndex = foundIndex >= 0 ? foundIndex : fallbackIndex;
    if (selectedIndex >= 0) selectedLayerIndexes.add(selectedIndex);
    const found = selectedIndex >= 0 ? rawLayers[selectedIndex] : null;
    const recs = asRecords(found?.records ?? (found?.title ? [found] : []), ml.id[0].toUpperCase());
    return { id: ml.id, num: ml.num, color: ml.color, name: ml.name, records: recs };
  });

  const skipped = [];
  rawLayers.forEach((layer, index) => {
    if (selectedLayerIndexes.has(index)) return;
    const id = rawLayerIds[index];
    skipped.push({
      kind: "layer",
      index,
      id,
      reason: !isRecord(layer) ? "malformed" : selectedLayerIds.has(id) ? "duplicate" : "unknown",
    });
  });

  const sources = evidenceRecords(obj);
  const evidenceIds = new Set();
  const reservedIds = new Set(sources.map((e) => scalar(e.id).trim()).filter(Boolean));
  let nextEvidenceId = 1;
  const evidence = sources.flatMap((e, i) => {
    let id = scalar(e.id).trim();
    if (!id) {
      do { id = `E${nextEvidenceId++}`; } while (reservedIds.has(id));
    }
    if (evidenceIds.has(id)) return [];
    evidenceIds.add(id);
    return [{
      id,
      title: localized(e.title || e.source_title) || `Source ${i + 1}`,
      url: scalar(e.url || e.source_url),
      proposedUrl: "",
      date: scalar(e.date || e.published_at || e.source_date),
      status: "unverified",
      quote: localized(e.quote || e.excerpt),
      design: supplied(e.design || e.study_design || e.measurement_method),
      limits: supplied(e.limits || e.limitations),
      counter: supplied(e.counter || e.counter_evidence),
    }];
  });

  const connectionField = Array.isArray(obj.connections) ? "connections" : "links";
  const connections = connectionRecords(obj)
    .filter((entry, index) => {
      if (entry && (entry.from || entry.from === 0) && (entry.to || entry.to === 0)) return true;
      skipped.push({
        kind: "connection",
        field: connectionField,
        index,
        from: isRecord(entry) ? scalar(entry.from).trim() : "",
        to: isRecord(entry) ? scalar(entry.to).trim() : "",
      });
      return false;
    })
    .map((c) => ({
      from: String(c.from),
      to: String(c.to),
      layerColor: scalar(c.layerColor),
      note: localized(c.note || c.relation || c.rationale),
    }));

  const layerIds = new Set(layers.flatMap((layer) => [layer.id, ...layer.records.map((record) => record.id)]));
  const otherRecords = recordsOutsideLayers(obj, new Set(connections
    .flatMap(({ from, to }) => [from.trim(), to.trim()])
    .filter((id) => id && !layerIds.has(id) && !evidenceIds.has(id))));

  const subj = obj.subject || {};
  const references = allEvidenceRefs(obj);
  const conceptualOnly = sourceAccess === "none" && sources.every((item) =>
    !scalar(item.url || item.source_url).trim() &&
    (item.source_type === "none" || /unsourced model synthesis/i.test(scalar(item.source_title)) ||
      (lens === "biopolitical" && sources.length === 1 && !references.includes(scalar(item.id)))));
  const analysis = {
    analysis_id: scalar(obj.analysis_id) || `case-${Date.now()}`,
    schema_version: lens === "biopolitical" ? "2.1.0" : "1.1.0",
    analysis_contract: lens === "biopolitical" ? "biopolitical-training-map-v2" : "strategic-analysis-v1",
    analysis_lens: lens,
    language: knownLanguage(obj.language) || knownLanguage(defaultLang) || "ar",
    isExample: false,
    conceptualOnly,
    subject: {
      title: localized(subj.title) || scalar(defaultTopic) || "Analysis",
      question: localized(subj.question || subj.central_question || defaultTopic),
      thesis: localized(subj.thesis || subj.executive_thesis || obj.conclusion?.summary),
      whoWantsWhat: localized(subj.whoWantsWhat || subj.context),
      whatChangesIt: localized(subj.whatChangesIt || obj.conclusion?.what_would_change),
    },
    aiSelfClaim: localized(obj.aiSelfClaim) || "Structured draft generated by your AI assistant.",
    layers,
    connections,
    ...(otherRecords.length ? { otherRecords } : {}),
    evidence,
    references,
    notes: Array.isArray(obj.audit)
      ? obj.audit.filter(isRecord).map((n, i) => ({
          id: scalar(n.id) || `N-${i + 1}`,
          title: localized(n.title) || "Review note",
          detail: localized(n.detail),
          disposition: "open",
        }))
      : [],
  };
  const validators = lens === "strategic" ? strategicSchemaValidators : biopoliticsSchemaValidators;
  importedSources.set(analysis, structuredClone(obj));
  if (skipped.length) skippedImportSources.set(analysis, skipped);
  if (validators.canonical(obj)) canonicalAnalyses.add(analysis);
  return analysis;
}

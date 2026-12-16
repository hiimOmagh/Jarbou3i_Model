/* Honest epistemic publication gate and non-auto-verifying repair helper. */

import { structuralIssues, unsourcedClaims } from "./mvp-integrity.js";
import { canonicalAnalysis } from "./mvp-parser.js";

export function sourceUrl(value) {
  if (!value) return "";
  try {
    const u = new URL(String(value).trim());
    return ["https:", "http:"].includes(u.protocol) && u.hostname ? u.href : "";
  } catch {
    return "";
  }
}

export function isConceptualDraftAnalysis(analysis) {
  if (!analysis?.conceptualOnly) return false;
  const ev = Array.isArray(analysis.evidence) ? analysis.evidence : [];
  return ev.every((item) => !sourceUrl(item.url));
}

export function missingSourceIds(analysis) {
  const evidence = Array.isArray(analysis.evidence) ? analysis.evidence : [];
  const knownIds = new Set(evidence.map((item) => item.id));
  const references = new Set(analysis.references || []);
  for (const layer of analysis.layers || []) {
    for (const record of layer.records || []) {
      for (const id of record.refs || []) references.add(id);
    }
  }
  return [...references].filter((id) => !knownIds.has(id));
}

export function computeGate(analysis, humanApproved = false) {
  if (!analysis) {
    return {
      mode: "empty",
      verified: 0,
      waived: 0,
      unverified: 0,
      disputed: 0,
      openNotes: 0,
      totalSrc: 0,
      blockers: 0,
      broken: [],
      unsourced: [],
    };
  }
  const ev = Array.isArray(analysis.evidence) ? analysis.evidence : [];
  const verified = ev.filter((e) => e.status === "verified" && sourceUrl(e.url)).length;
  const waived = ev.filter((e) => e.status === "waived").length;
  const disputed = ev.filter((e) => e.status === "disputed").length;
  const unverified = ev.length - verified - waived - disputed;
  const openNotes = (analysis.notes || []).filter((n) => n.disposition === "open").length;

  // Recalculated on every call, so a later change to the analysis cannot keep an old result.
  const missing = missingSourceIds(analysis);
  const broken = structuralIssues(analysis, missing);
  const unsourced = unsourcedClaims(analysis);

  if (isConceptualDraftAnalysis(analysis)) {
    return {
      mode: "conceptual",
      verified: 0,
      waived: 0,
      unverified: 0,
      disputed: 0,
      openNotes,
      totalSrc: 0,
      blockers: 0,
      broken,
      unsourced: [],
    };
  }

  // Full-format files export as imported and cannot record the choice.
  // Keeping an unsourced claim never clears the gate.
  const waivable = !canonicalAnalysis(analysis);
  const dangling = missing.length;
  const blockers = Math.max(1 - verified, unverified + waived + disputed + openNotes + dangling + broken.length + unsourced.length);
  const mode = blockers > 0 ? "needs_check" : (humanApproved === analysis ? "approved" : "eligible");
  return {
    mode,
    verified,
    waived,
    unverified,
    disputed,
    openNotes,
    dangling,
    waivable,
    broken,
    unsourced,
    totalSrc: ev.length,
    blockers,
  };
}

export function applyRepairPatchToAnalysis(analysis, patchData) {
  if (!analysis || !patchData || typeof patchData !== "object") return 0;
  let proposals = 0;
  const updates = Array.isArray(patchData.evidence_updates) ? patchData.evidence_updates : [];
  updates.forEach((u) => {
    const ev = (analysis.evidence || []).find((x) => x.id === u?.id);
    const valid = sourceUrl(u?.url);
    if (ev && valid) {
      ev.proposedUrl = valid;
      if (u.date) ev.date = String(u.date);
      // Never auto-verify from AI patch; human must inspect & click Verify with link.
      proposals += 1;
    }
  });
  return proposals;
}

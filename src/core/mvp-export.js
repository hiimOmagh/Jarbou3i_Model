/* Standalone CSP-safe HTML report and canonical JSON export builders. */

import { computeGate, sourceUrl } from "./mvp-gate.js";
import { canonicalAnalysis, WORKBENCH_ANALYSIS_ARTIFACT } from "./mvp-parser.js";

export function safeLayerColor(value) {
  const allowed = /^(?:var\(--j-(?:l[1-9]|signal)\)|#(?:[\da-f]{3}|[\da-f]{4}|[\da-f]{6}|[\da-f]{8}))$/i;
  return typeof value === "string" && allowed.test(value) ? value : "var(--j-signal)";
}

export function safeFilenameStem(value) {
  const stem = String(value ?? "").replace(/[^a-z0-9_-]+/gi, "-").replace(/^-+|-+$/g, "").slice(0, 80);
  return !stem || /^(?:con|prn|aux|nul|com[0-9]|lpt[0-9])$/i.test(stem) ? "jarbou3i" : stem;
}

export function escapeHtml(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[c]));
}

export function safeJsonForScript(value) {
  return JSON.stringify(value)
    .replaceAll("<", "\\u003c")
    .replaceAll(">", "\\u003e")
    .replaceAll("&", "\\u0026");
}

export function buildExportReportHtml({
  analysis,
  gate,
  verified = false,
  t,
  loc,
  appVersion,
}) {
  if (verified && (gate.mode !== "approved" || computeGate(analysis, analysis).mode !== "approved")) {
    throw new Error("A Verified report needs a complete review and human approval.");
  }
  const reportLang = analysis.language || "ar";
  const isRtl = reportLang === "ar";
  const banner = verified
    ? escapeHtml(t("status_approved"))
    : (gate.mode === "conceptual"
        ? escapeHtml(t("status_conceptual"))
        : escapeHtml(t("exportDraftBanner")));

  const layersHtml = (analysis.layers || [])
    .map((l) => {
      const items = (l.records || [])
        .map((r) => `<li><strong>[${escapeHtml(r.id)}] ${escapeHtml(loc(r.title))}</strong>: ${escapeHtml(loc(r.detail))}</li>`)
        .join("");
      return `<section class="layer"><h2>${escapeHtml(l.num)}. ${escapeHtml(loc(l.name))}</h2><ul>${items}</ul></section>`;
    })
    .join("");

  const evHtml = (analysis.evidence || [])
    .map((e) => {
      const url = sourceUrl(e.url);
      return `<li>[${escapeHtml(e.id)}] (${escapeHtml(t("ev_" + e.status))}) — ${escapeHtml(loc(e.title))}${url ? ` — <a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(url)}</a>` : ""}</li>`;
    })
    .join("");

  const canonical = buildCanonicalJsonPayload({ analysis, appVersion });

  return `<!doctype html>
<html lang="${escapeHtml(reportLang)}" dir="${isRtl ? "rtl" : "ltr"}">
<head>
<meta charset="utf-8" />
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="app-version" content="${escapeHtml(appVersion)}" />
<title>${escapeHtml(loc(analysis.subject?.title))}</title>
<style>
  body { font: 16px/1.6 system-ui, -apple-system, sans-serif; max-width: 74ch; margin: 40px auto; padding: 0 20px; color: #15171b; background: #f8f8f6; }
  .banner { padding: 12px 16px; border-top: 4px solid ${verified ? "#17733f" : gate.mode === "conceptual" ? "#1f5bc4" : "#8a5300"}; background: #ffffff; margin-bottom: 24px; }
  .brief { background: #ffffff; border-top: 3px solid #15171b; padding: 16px; margin-bottom: 24px; }
  .layer { margin-top: 20px; border-top: 2px solid #dcdcd6; padding-top: 12px; }
  @media (prefers-color-scheme: dark) {
    body { background: #0f1b30; color: #f2f0ea; }
    .banner, .brief { background: #142440; border-color: #8db2f5; }
    a { color: #8db2f5; }
  }
</style>
</head>
<body data-analysis-lens="${escapeHtml(analysis.analysis_lens)}" data-publication-gate="${escapeHtml(gate.mode)}">
<main>
  <div class="banner"><strong>${banner}</strong></div>
  <h1>${escapeHtml(loc(analysis.subject?.title))}</h1>
  <section class="brief">
    <p><strong>${escapeHtml(t("findingLabel"))}:</strong> ${escapeHtml(loc(analysis.subject?.thesis))}</p>
    <p><strong>${escapeHtml(t("whoWantsLabel"))}:</strong> ${escapeHtml(loc(analysis.subject?.whoWantsWhat) || "—")}</p>
    <p><strong>${escapeHtml(t("changeMindLabel"))}:</strong> ${escapeHtml(loc(analysis.subject?.whatChangesIt) || "—")}</p>
  </section>
  ${layersHtml}
  <section class="layer">
    <h2>${escapeHtml(t("tabEvidence"))}</h2>
    <ul>${evHtml || `<li>${escapeHtml(t("noUrl"))}</li>`}</ul>
  </section>
</main>
<script type="application/json" id="canonical-analysis">${safeJsonForScript(canonical)}</script>
</body>
</html>`;
}

export function buildCanonicalJsonPayload({
  analysis,
  appVersion,
  exportedAt = new Date().toISOString(),
}) {
  if (typeof appVersion !== "string" || !appVersion.trim()) {
    throw new Error("appVersion is required for analysis export.");
  }
  const canonical = canonicalAnalysis(analysis);
  if (canonical) return structuredClone(canonical);
  const { analysis_contract, schema_version, ...workbenchAnalysis } = analysis;
  return {
    artifact: WORKBENCH_ANALYSIS_ARTIFACT,
    artifact_version: 1,
    app_version: appVersion,
    analysis: workbenchAnalysis,
    exported_at: exportedAt,
  };
}

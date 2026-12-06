/* Phase 3 (Export): Human review sign-off and HTML/JSON/Print exports. */

import { computeGate } from "../core/mvp-gate.js";
import { buildCanonicalJsonPayload, buildExportReportHtml, escapeHtml } from "../core/mvp-export.js";
import { ICONS } from "./topic-starters.js";
import { renderPhaseExplore } from "./phase-explore.js";

export function renderPhaseExport(state, { t, tt, loc }) {
  const a = state.analysis;
  if (!a) return renderPhaseExplore(state, { t, tt, loc });

  const gate = computeGate(a, state.humanApproved);
  const canSignOff = gate.mode === "eligible";
  const canVerified = gate.mode === "approved";
  const isConceptual = gate.mode === "conceptual";

  return `
    <div class="j-export-grid">
      <section class="j-card" data-tone="${canVerified ? "ok" : isConceptual ? "signal" : "warn"}">
        <h2 class="j-title j-sec-subhead">${escapeHtml(t("signoffTitle"))}</h2>
        ${isConceptual ? `<div class="j-note" data-tone="signal">${escapeHtml(t("status_conceptual"))}</div>` : ""}
        ${gate.mode === "needs_check" ? `<div class="j-note" data-tone="warn">${escapeHtml(t("signoffLockedNote"))}</div>` : ""}
        <p class="j-sec-note">${escapeHtml(t("signoffBody"))}</p>
        <button class="j-btn" data-variant="primary" type="button" id="btnSignoff" ${canSignOff ? "" : "disabled"}>${ICONS.check}<span>${escapeHtml(canVerified ? t("signoffApproved") : t("signoffBtn"))}</span></button>
      </section>

      <section class="j-card" data-tone="signal">
        <h2 class="j-title j-sec-subhead">${escapeHtml(t("exportTitle"))}</h2>
        <p class="j-sec-note">${escapeHtml(t("draftNote"))}</p>
        <div class="j-btn-row">
          <button class="j-btn" data-variant="primary" type="button" id="btnDlDraft">${escapeHtml(isConceptual ? t("dlConcBtn") : t("dlDraftBtn"))}</button>
          <button class="j-btn" type="button" id="btnDlVerified" ${canVerified ? "" : "disabled"}>${escapeHtml(t("dlVerifiedBtn"))}</button>
          <button class="j-btn" type="button" id="btnDlJson" ${canVerified || isConceptual ? "" : "disabled"}>${escapeHtml(t("dlJsonBtn"))}</button>
          <button class="j-btn" data-variant="ghost" type="button" id="btnPrint">${escapeHtml(t("printBtn"))}</button>
        </div>
      </section>
    </div>`;
}

function downloadFile(filename, content, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const u = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = u;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(u), 2000);
}

export function bindPhaseExportEvents(state, { $, t, loc, appVersion, render, showToast }) {
  const signBtn = $("btnSignoff");
  if (signBtn) {
    signBtn.onclick = () => {
      if (computeGate(state.analysis, state.humanApproved).mode !== "eligible") return;
      state.humanApproved = state.analysis;
      render();
      showToast(t("signoffApproved"));
    };
  }

  const doHtmlExport = (verified) => {
    const a = state.analysis;
    if (!a) return;
    const gate = computeGate(a, state.humanApproved);
    const htmlDoc = buildExportReportHtml({ analysis: a, gate, verified, t, loc, appVersion });
    const fname = `${a.analysis_id || "jarbou3i"}${verified ? "-verified.html" : "-draft.html"}`;
    downloadFile(fname, htmlDoc, "text/html");
    showToast(fname);
  };

  const dlD = $("btnDlDraft");
  if (dlD) dlD.onclick = () => doHtmlExport(false);

  const dlV = $("btnDlVerified");
  if (dlV) dlV.onclick = () => doHtmlExport(true);

  const dlJ = $("btnDlJson");
  if (dlJ) {
    dlJ.onclick = () => {
      const a = state.analysis;
      if (!a) return;
      const payload = buildCanonicalJsonPayload({ analysis: a, appVersion });
      const fname = `${a.analysis_id || "jarbou3i"}.json`;
      downloadFile(fname, JSON.stringify(payload, null, 2), "application/json");
      showToast(fname);
    };
  }

  const prt = $("btnPrint");
  if (prt) prt.onclick = () => window.print();
}

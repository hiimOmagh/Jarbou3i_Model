/* Native <dialog> + inert controllers for the workbench. */

import { extractJsonTolerant } from "../core/mvp-parser.js";
import { buildRepairPrompt } from "../core/mvp-prompts.js";
import { applyRepairPatchToAnalysis, isConceptualDraftAnalysis, sourceUrl } from "../core/mvp-gate.js";
import { escapeHtml } from "../core/mvp-export.js";
import { ICONS } from "./topic-starters.js";

export function createDialogsController(state, { $, t, tt, loc, appVersion, render, showToast, copyText, saveReview, showExample }) {
  const replaceExample = $("replaceExampleDialog");
  function openDialog(dlg, trigger) {
    if (!dlg || dlg.open) return;
    state.lastTrigger = trigger || document.activeElement;
    const shell = $("appShell");
    if (shell) shell.inert = true;
    dlg.showModal();
  }

  function cleanupDialogClose(event) {
    const shell = $("appShell");
    if (shell) shell.inert = false;
    if (state.lastTrigger && typeof state.lastTrigger.focus === "function" && document.contains(state.lastTrigger)) {
      state.lastTrigger.focus();
    } else if (event.currentTarget.id === "casesDialog") {
      $("btnCases").focus();
    }
  }

  function openInspector(kind, id, layerId, trigger) {
    const a = state.analysis;
    if (!a) return;
    if (kind === "record") {
      const l = a.layers.find((x) => x.id === layerId);
      const r = l && l.records.find((x) => x.id === id);
      if (!r) return;
      const conceptual = isConceptualDraftAnalysis(a);
      $("inspId").textContent = `${r.id} · ${loc(l.name)}`;
      $("inspTitle").textContent = loc(r.title);
      $("inspBody").innerHTML = `
        <p dir="auto" class="j-insp-detail">${escapeHtml(loc(r.detail))}</p>
        ${r.meta ? `<div class="j-chip j-insp-meta">${escapeHtml(loc(r.meta))}</div>` : ""}
        <div class="j-label j-insp-label">${escapeHtml(t("citingClaimsLabel"))}</div>
        <div class="j-chip-row j-insp-chips">
          ${(r.refs || []).map((eid) => {
            if (a.evidence.some((x) => x.id === eid)) {
              return `<button class="j-ref-chip" type="button" data-insp-ev="${escapeHtml(eid)}">[${escapeHtml(eid)}]</button>`;
            }
            if (conceptual) return `<span class="j-ref-chip">[${escapeHtml(eid)}]</span>`;
            return `<span class="j-ref-chip" data-kind="evidence-missing">[${escapeHtml(eid)}] ${escapeHtml(t("ev_missing"))}</span>`;
          }).join("") || `<span class="j-sec-note">${escapeHtml(t("noUrl"))}</span>`}
        </div>`;
      $("inspFoot").innerHTML = `<button class="j-btn" data-variant="primary" type="button" id="btnInspOk">${escapeHtml(t("closeBtn"))}</button>`;
    } else {
      const ev = a.evidence.find((x) => x.id === id);
      if (!ev) return;
      $("inspId").textContent = `${ev.id} · ${t(`ev_${ev.status}`)}`;
      $("inspTitle").textContent = loc(ev.title);
      $("inspBody").innerHTML = `
        <p dir="auto"><strong>${escapeHtml(t("designLabel"))}:</strong> ${escapeHtml(loc(ev.design) || t("notProvided"))}</p>
        <p dir="auto" class="j-insp-p"><strong>${escapeHtml(t("limitsLabel"))}:</strong> ${escapeHtml(loc(ev.limits) || t("notProvided"))}</p>
        <p dir="auto" class="j-insp-p"><strong>${escapeHtml(t("counterLabel"))}:</strong> ${escapeHtml(loc(ev.counter) || t("notProvided"))}</p>
        <div class="j-field j-insp-field">
          <label for="inpEvUrl">${escapeHtml(t("locatorLabel"))}</label>
          <input class="j-input" id="inpEvUrl" type="url" dir="ltr" value="${escapeHtml(ev.url || ev.proposedUrl || "")}" />
        </div>
        <div class="j-field">
          <label for="inpEvQuote">${escapeHtml(t("quoteLabel"))}</label>
          <input class="j-input" id="inpEvQuote" type="text" value="${escapeHtml(ev.quote || "")}" />
        </div>`;
      $("inspFoot").innerHTML = `
        <button class="j-btn" data-variant="primary" type="button" id="btnInspVerify">${escapeHtml(t("verifyBtn"))}</button>
        <button class="j-btn" type="button" id="btnInspOk">${escapeHtml(t("closeBtn"))}</button>`;
      $("btnInspVerify").onclick = async () => {
        const u = sourceUrl($("inpEvUrl").value);
        if (!u) {
          showToast(t("needsUrlToast"));
          $("inpEvUrl").focus();
          return;
        }
        ev.url = u;
        ev.proposedUrl = "";
        ev.quote = $("inpEvQuote").value.trim();
        ev.status = "verified";
        state.humanApproved = false;
        const saved = await saveReview();
        $("inspectorDialog").close();
        render();
        if (saved) showToast(`${ev.id} · ${t("ev_verified")}`);
      };
    }
    $("inspBody").querySelectorAll("[data-insp-ev]").forEach((b) => {
      b.onclick = () => openInspector("evidence", b.dataset.inspEv, null, b);
    });
    $("btnInspOk").onclick = () => $("inspectorDialog").close();
    openDialog($("inspectorDialog"), trigger);
  }

  function openRepair(trigger) {
    const a = state.analysis;
    if (!a) return;
    const openEv = (a.evidence || []).filter((e) => e.status !== "verified" && e.status !== "waived");
    const promptTxt = buildRepairPrompt(a, loc);
    $("repairTitle").textContent = t("repairTitle");
    $("btnCancelRepair").textContent = t("closeBtn");
    $("btnApplyRepair").textContent = t("repairApplyBtn");
    $("repairBody").innerHTML = `
      <p class="j-sec-note">${escapeHtml(openEv.length ? tt("repairDesc", { n: openEv.length }) : t("missingSourcesNotice"))}</p>
      <pre class="j-textarea j-code j-prompt-pre" dir="ltr">${escapeHtml(promptTxt)}</pre>
      <div class="j-btn-row j-repair-copy"><button class="j-btn" data-size="sm" data-variant="primary" type="button" id="btnCopyRepair">${ICONS.copy}<span>${escapeHtml(t("repairCopyBtn"))}</span></button></div>
      <div class="j-field">
        <label for="inpRepairPatch">${escapeHtml(t("repairPasteLabel"))}</label>
        <textarea class="j-input j-textarea j-code" id="inpRepairPatch" dir="ltr" rows="5">${escapeHtml(state.repairPatchText)}</textarea>
      </div>`;
    $("btnCopyRepair").onclick = () => {
      copyText(promptTxt);
      showToast(t("copiedToast"));
    };
    $("inpRepairPatch").oninput = (e) => { state.repairPatchText = e.target.value; };
    openDialog($("repairDialog"), trigger);
  }

  async function applyRepairPatch() {
    const parsed = extractJsonTolerant($("inpRepairPatch")?.value || state.repairPatchText);
    if (!parsed.ok) {
      showToast(t("repairErrToast"));
      return;
    }
    const proposals = applyRepairPatchToAnalysis(state.analysis, parsed.data);
    state.humanApproved = false;
    state.repairPatchText = "";
    const saved = await saveReview();
    $("repairDialog").close();
    render();
    if (saved) showToast(proposals ? tt("repairAppliedToast", { n: proposals }) : t("repairNoneToast"));
  }

  function openCouncil(trigger) {
    $("councilTitle").textContent = tt("councilTitle", { version: appVersion });
    $("btnDoneCouncil").textContent = t("okBtn");
    $("councilBody").innerHTML = `
      <div class="j-note" data-tone="signal">
        <p class="j-sec-note">${escapeHtml(t("councilIntro"))}</p>
      </div>
      <h3 class="j-title j-council-h3">${escapeHtml(t("councilDoneH"))}</h3>
      <ul class="j-council-list">
        ${["councilDone1", "councilDone2", "councilDone3"].map((k) => `<li>${escapeHtml(t(k))}</li>`).join("")}
      </ul>
      <h3 class="j-title j-council-h3">${escapeHtml(t("councilNextH"))}</h3>
      <ul class="j-council-list">
        ${["councilNext1", "councilNext2"].map((k) => `<li>${escapeHtml(t(k))}</li>`).join("")}
      </ul>`;
    openDialog($("councilDialog"), trigger);
  }

  function openReplaceExample(trigger) {
    replaceExample.returnValue = "";
    $("replaceExampleTitle").textContent = t("replaceWithExample");
    $("replaceExampleBody").textContent = t("replaceWithExampleBody");
    $("btnCancelExample").textContent = t("cancelExampleBtn");
    $("btnReplaceExample").textContent = t("replaceExampleBtn");
    openDialog(replaceExample, trigger);
  }

  [$("inspectorDialog"), $("repairDialog"), $("councilDialog"), $("olderResearchDialog"), $("casesDialog"), replaceExample].forEach((dlg) => {
    if (dlg) dlg.addEventListener("close", cleanupDialogClose);
  });
  replaceExample.addEventListener("close", () => {
    if (replaceExample.returnValue === "replace") {
      showExample();
      $("mainContent").focus();
    }
  });
  $("btnCancelExample").onclick = () => replaceExample.close();
  $("btnReplaceExample").onclick = () => replaceExample.close("replace");
  const closeInsp = $("btnCloseInsp");
  if (closeInsp) closeInsp.onclick = () => $("inspectorDialog").close();
  const closeRepair = $("btnCloseRepair");
  if (closeRepair) closeRepair.onclick = () => $("repairDialog").close();
  const cancelRepair = $("btnCancelRepair");
  if (cancelRepair) cancelRepair.onclick = () => $("repairDialog").close();
  const applyRepair = $("btnApplyRepair");
  if (applyRepair) applyRepair.onclick = applyRepairPatch;
  const closeCouncil = $("btnCloseCouncil");
  if (closeCouncil) closeCouncil.onclick = () => $("councilDialog").close();
  const doneCouncil = $("btnDoneCouncil");
  if (doneCouncil) doneCouncil.onclick = () => $("councilDialog").close();

  return { openDialog, openInspector, openRepair, openCouncil, openReplaceExample };
}

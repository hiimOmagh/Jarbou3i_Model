/* Phase 2 (Explore): At-a-glance brief, Transit model map, Case file, Connections SVG, Evidence & notes. */

import { computeGate, missingSourceIds } from "../core/mvp-gate.js";
import { escapeHtml, safeLayerColor } from "../core/mvp-export.js";
import { skippedImportContent } from "../core/mvp-parser.js";
import { ICONS } from "./topic-starters.js";
import { renderConnectionsSvg } from "./svg-connections.js";

export function renderSkippedImport(analysis, t) {
  const skipped = skippedImportContent(analysis);
  if (!skipped.length) return "";
  const rows = skipped.map((item) => {
    if (item.kind === "layer") {
      const reason = item.reason === "duplicate" ? "skippedDuplicateLayer"
        : item.reason === "malformed" ? "skippedMalformedLayer" : "skippedUnknownLayer";
      const locator = item.id ? `layers[${item.index}] · ${item.id}` : `layers[${item.index}]`;
      return `<li><bdi class="j-code" dir="ltr">${escapeHtml(locator)}</bdi> — ${escapeHtml(t(reason))}</li>`;
    }
    const path = `${item.field || "connections"}[${item.index}]`;
    const ends = [item.from ? `from: ${item.from}` : "", item.to ? `to: ${item.to}` : ""].filter(Boolean).join(" · ");
    const locator = ends ? `${path} · ${ends}` : path;
    return `<li><bdi class="j-code" dir="ltr">${escapeHtml(locator)}</bdi> — ${escapeHtml(t("skippedMalformedConnection"))}</li>`;
  }).join("");
  return `<div class="j-note" data-tone="warn" role="status" id="skippedImportNotice">
      <p>${escapeHtml(t("skippedImportNotice"))}</p>
      <ul>${rows}</ul>
    </div>`;
}

export function renderLensInterchange({ analysis, humanApproved, partner, confirm }, { t, tt, loc }) {
  const lensName = (lens) => t(lens === "strategic" ? "lensStrategic" : "lensBio");
  const otherLens = lensName(analysis.analysis_lens === "strategic" ? "biopolitical" : "strategic");
  const confirmation = confirm ? `
    <div class="j-note" data-tone="warn">
      <p class="j-note-body" id="lensDiscardPrompt">${escapeHtml(t(confirm === "run" ? "lensDiscardAsk" : "casesDiscardDraft"))}</p>
      <div class="j-btn-row">
        <button class="j-btn" type="button" id="btnConfirmLens" aria-describedby="lensDiscardPrompt">${escapeHtml(t("lensDiscardContinue"))}</button>
        <button class="j-btn" type="button" id="btnKeepLens">${escapeHtml(t("casesCancel"))}</button>
      </div>
    </div>` : "";
  if (!partner) return `
    <button class="j-btn" type="button" id="btnRunOtherLens">${escapeHtml(tt("runOtherLens", { lens: otherLens }))}</button>
    ${confirmation}`;

  const gateKeys = { approved: "casesApproved", eligible: "casesEligible", needs_check: "lensNeedsReview", conceptual: "casesConceptual" };
  const active = { lens: analysis.analysis_lens, gate: computeGate(analysis, humanApproved) };
  const radios = ["strategic", "biopolitical"].map((lens) => {
    const checked = active.lens === lens;
    const { gate } = checked ? active : partner;
    return `<button type="button" role="radio" data-lens-option="${lens}" data-gate="${gate.mode}" aria-checked="${checked}" tabindex="${checked ? 0 : -1}">
      <strong>${escapeHtml(lensName(lens))}</strong><span>${escapeHtml(t(gateKeys[gate.mode]))}</span>
    </button>`;
  }).join("");
  const additions = [...new Set(partner.additions.map((value) => loc(value).trim()).filter(Boolean))].slice(0, 3);
  return `
    <div class="j-seg j-lens-seg" id="lensSeg" role="radiogroup" aria-label="${escapeHtml(t("lensInterchangeLabel"))}">${radios}</div>
    ${confirmation}
    <details class="j-disclosure j-partner-fold">
      <summary>${escapeHtml(t("partnerFoldTitle"))}</summary>
      <div class="j-partner-body">
        <p class="j-sec-note">${escapeHtml(t(gateKeys[partner.gate.mode]))}</p>
        ${additions.length ? `<ul>${additions.map((value) => `<li dir="auto">${escapeHtml(value)}</li>`).join("")}</ul>`
          : `<p class="j-sec-note">${escapeHtml(t("partnerNoAdditions"))}</p>`}
        <button class="j-btn" data-size="sm" type="button" id="btnFoldSwitchPartner">${escapeHtml(tt("switchToPartner", { lens: otherLens }))}</button>
      </div>
    </details>`;
}

export function renderBrokenReferences(gate, t) {
  if (!gate.broken.length) return "";
  return `<div class="j-note" data-tone="warn" role="status" id="brokenReferences">
      <p>${escapeHtml(t("brokenRefsNotice"))}</p>
      <ul>${gate.broken.map(({ path, reference }) =>
        `<li><bdi class="j-code" dir="ltr">${escapeHtml(path)}${reference ? ` → ${escapeHtml(reference)}` : ""}</bdi></li>`).join("")}</ul>
    </div>`;
}

export function renderUnsourcedClaims(gate, t, loc) {
  if (!gate.unsourced?.length) return "";
  return `<div class="j-note" data-tone="warn" role="status" id="unsourcedClaims"><p>${escapeHtml(t("unsourcedClaimsNotice"))}</p><ul>${gate.unsourced.map(({ id, title }) => `<li dir="auto">${escapeHtml([id, loc(title)].filter(Boolean).join(": "))}</li>`).join("")}</ul></div>`;
}

export function renderPhaseExplore(state, { t, tt, loc }) {
  if (!state.analysis) {
    return `<section class="j-card"><p class="j-sec-note">${escapeHtml(t("welcomeSub"))}</p><button class="j-btn" data-variant="primary" type="button" id="btnBackP1">${escapeHtml(t("phase1"))}</button></section>`;
  }

  const a = state.analysis;
  const gate = computeGate(a, state.humanApproved);
  const conceptual = gate.mode === "conceptual";
  const missing = conceptual ? [] : missingSourceIds(a);
  const unsourced = new Set(gate.waivable ? a.unsourcedRefs : []);
  const openMissing = gate.dangling ?? 0;
  // The repair prompt skips what the user chose to keep without a source.
  const canRepair = gate.unverified + gate.disputed + missing.filter((id) => !unsourced.has(id)).length > 0;
  const evidenceChecks = gate.unverified + gate.waived + gate.disputed + gate.openNotes + openMissing;
  const evidenceCount = !conceptual || gate.openNotes > 0 ? ` (${evidenceChecks})` : "";
  const isBio = a.layers.length > 6;
  const totalRecs = a.layers.reduce((s, l) => s + l.records.length, 0);
  const statusTone = gate.mode === "approved" || gate.mode === "eligible" ? "ok" : gate.mode === "conceptual" ? "signal" : "warn";
  const checks = gate.unverified + gate.waived + gate.disputed + gate.openNotes + openMissing + gate.broken.length + gate.unsourced.length;
  let statusText = t(`status_${gate.mode}`);
  if (gate.mode === "needs_check") {
    statusText = checks ? tt("status_needs_check", { n: checks }) : t("status_needs_verified_source");
  }

  const mapHtml = `
    <section class="j-map-wrap" aria-label="${escapeHtml(t("modelMapLabel"))}">
      <div class="j-map-head">
        <div class="j-chip-row">
          <span class="j-chip" data-tone="signal">${escapeHtml(a.analysis_lens === "strategic" ? t("lensStrategic") : t("lensBio"))}</span>
          <span class="j-chip">${escapeHtml(t("analysisLangLabel"))}: ${escapeHtml((a.language || "en").toUpperCase())}</span>
        </div>
        <button class="j-btn" data-size="sm" type="button" id="btnAllLayers" ${state.selectedLayer === "all" ? "disabled" : ""}>${escapeHtml(t("allLayersBtn"))}</button>
      </div>
      <div class="j-map-line" data-vertical="${isBio ? "true" : "false"}">
        ${a.layers.map((l) => {
          const pressed = state.selectedLayer === l.id;
          const stretchW = Math.max(48, l.records.length * 42);
          const vLen = Math.min(72, Math.max(18, l.records.length * 16));
          const refs = [...new Set(l.records.flatMap((r) => r.refs || []))];
          const openRefs = refs.filter((eid) => {
            const ev = a.evidence.find((x) => x.id === eid);
            return ev && ev.status !== "verified";
          }).length;
          return `
            <button class="j-map-station" type="button" data-map-layer="${escapeHtml(l.id)}" aria-pressed="${pressed}" style="--j-layer:${l.color};--j-vlen:${vLen}px">
              <span class="j-map-name"><span>${l.num}.</span><span>${escapeHtml(loc(l.name))}</span></span>
              <span class="j-map-track-row">
                <span class="j-map-dot">${l.num}</span>
                <span class="j-map-stretch" style="min-width:${stretchW}px"></span>
              </span>
              <span class="j-map-count">${escapeHtml(tt("recordCount", { n: l.records.length }))}${openRefs ? ` · <span class="j-map-check">${escapeHtml(tt("needsCheckChip", { n: openRefs }))}</span>` : ""}</span>
            </button>`;
        }).join("")}
      </div>
    </section>`;

  let tabBody = "";
  if (state.activeTab === "case") {
    const visible = state.selectedLayer === "all" ? a.layers : a.layers.filter((l) => l.id === state.selectedLayer);
    const q = state.searchFilter.trim().toLowerCase();
    const matchCount = q
      ? a.layers.reduce((n, l) => n + l.records.filter((r) => `${r.id} ${loc(r.title)} ${loc(r.detail)}`.toLowerCase().includes(q)).length, 0)
      : totalRecs;
    tabBody = `
      <div class="j-case-toolbar">
        <div class="j-field j-search-field">
          <label class="j-sr-only" for="inpCaseFilter">${escapeHtml(t("filterPh"))}</label>
          <input class="j-input" id="inpCaseFilter" type="search" value="${escapeHtml(state.searchFilter)}" placeholder="${escapeHtml(t("filterPh"))}" />
        </div>
        <span class="j-case-count">${escapeHtml(tt("filterCount", { n: matchCount, m: totalRecs }))}</span>
        ${state.searchFilter.trim() ? `<button class="j-btn" data-size="sm" type="button" data-clear-filter>${escapeHtml(t("clearFilter"))}</button>` : ""}
      </div>
      ${matchCount === 0 ? `<p class="j-sec-note">${escapeHtml(t("noMatch"))}</p>` : ""}
      ${visible.map((l) => {
        const recs = q ? l.records.filter((r) => `${r.id} ${loc(r.title)} ${loc(r.detail)}`.toLowerCase().includes(q)) : l.records;
        if (!recs.length) return "";
        return `
          <section class="j-layer-section" style="--j-layer:${l.color}">
            <div class="j-layer-head">
              <span class="j-layer-badge">${l.num}</span>
              <h3 class="j-title j-layer-title">${escapeHtml(loc(l.name))}</h3>
            </div>
            <div class="j-layer-track">
              ${recs.map((r) => `
                <article class="j-record">
                  <div class="j-record-top">
                    <span class="j-rec-id">${escapeHtml(r.id)}</span>
                    ${r.meta ? `<span class="j-chip">${escapeHtml(loc(r.meta))}</span>` : ""}
                  </div>
                  <h4 class="j-record-title" dir="auto">${escapeHtml(loc(r.title))}</h4>
                  <p class="j-record-detail" dir="auto">${escapeHtml(loc(r.detail))}</p>
                  <div class="j-chip-row j-record-actions">
                    <button class="j-ref-chip" type="button" data-open-rec="${escapeHtml(l.id)}:${escapeHtml(r.id)}">${escapeHtml(t("inspectBtn"))}</button>
                    ${(r.refs || []).map((eid) => {
                      const ev = a.evidence.find((x) => x.id === eid);
                      if (conceptual) {
                        return ev
                          ? `<button class="j-ref-chip" type="button" data-open-ev="${escapeHtml(eid)}">[${escapeHtml(eid)}]</button>`
                          : `<span class="j-ref-chip">[${escapeHtml(eid)}]</span>`;
                      }
                      if (!ev) return `<span class="j-ref-chip" data-kind="evidence-missing">[${escapeHtml(eid)}] ${escapeHtml(t("ev_missing"))}</span>`;
                      const st = ev.status;
                      const kind = st === "verified" ? "evidence" : st === "waived" ? "evidence-waived" : "evidence-unverified";
                      return `<button class="j-ref-chip" type="button" data-kind="${kind}" data-open-ev="${escapeHtml(eid)}">[${escapeHtml(eid)}] ${escapeHtml(t(`ev_${st}`))}</button>`;
                    }).join("")}
                  </div>
                </article>`).join("")}
            </div>
          </section>`;
      }).join("")}`;
  } else if (state.activeTab === "connections") {
    const recIndex = Object.create(null);
    a.layers.forEach((l) => l.records.forEach((r) => { recIndex[r.id] = { layer: l, rec: r }; }));
    const isGap = (c) => [...(recIndex[c.from]?.rec.refs || []), ...(recIndex[c.to]?.rec.refs || [])].some((eid) => {
      const ev = a.evidence.find((x) => x.id === eid);
      return !ev || ev.status !== "verified";
    });
    const conns = (a.connections || []).filter((c) => state.connFilter === "all" || isGap(c));
    tabBody = `
      <div class="j-graph-wrap">
        <div class="j-graph-toolbar">
          <span class="j-sec-note">${escapeHtml(t("connHint"))}</span>
          <div class="j-seg" role="radiogroup" aria-label="${escapeHtml(t("tabConn"))}">
            <button type="button" role="radio" data-conn-filter="all" aria-checked="${state.connFilter === "all"}">${escapeHtml(t("connAll"))}</button>
            <button type="button" role="radio" data-conn-filter="gaps" aria-checked="${state.connFilter === "gaps"}">${escapeHtml(t("connGaps"))}</button>
          </div>
        </div>
        ${renderConnectionsSvg(a, conns, { t, loc })}
      </div>
      <div class="j-conn-grid">
        ${conns.map((c) => `
          <div class="j-conn-card" style="--j-layer:${isGap(c) ? "var(--j-warn)" : safeLayerColor(c.layerColor)}">
            <div class="j-chip-row j-conn-endpoints">
              <button class="j-ref-chip" type="button" data-open-rec="${escapeHtml(recIndex[c.from]?.layer.id || "")}:${escapeHtml(c.from)}">${escapeHtml(c.from)}</button>
              ${ICONS.arrow}
              <button class="j-ref-chip" type="button" data-open-rec="${escapeHtml(recIndex[c.to]?.layer.id || "")}:${escapeHtml(c.to)}">${escapeHtml(c.to)}</button>
            </div>
            <p dir="auto">${escapeHtml(loc(c.note))}</p>
          </div>`).join("")}
      </div>`;
  } else {
    tabBody = `
      <div class="j-ev-toolbar">
        <span class="j-label">${escapeHtml(tt("evSummary", { v: gate.verified, t: gate.totalSrc }))}</span>
        ${canRepair ? `<button class="j-btn" data-size="sm" type="button" id="btnOpenRepair2">${escapeHtml(t("nextFixBtn"))}</button>` : ""}
      </div>
      <div class="j-ev-list">
        ${a.evidence.map((ev) => {
          const tone = ev.status === "verified" ? "ok" : ev.status === "disputed" ? "crit" : ev.status === "waived" ? "signal" : "warn";
          const citing = a.layers.flatMap((l) => l.records.filter((r) => (r.refs || []).includes(ev.id)).map((r) => ({ lid: l.id, rid: r.id })));
          return `
            <article class="j-card j-ev-card" data-tone="${tone}">
              <div class="j-ev-top">
                <div class="j-chip-row">
                  <span class="j-rec-id">${escapeHtml(ev.id)}</span>
                  <span class="j-status" data-tone="${tone}"><span class="j-status-shape"></span><span>${escapeHtml(t(`ev_${ev.status}`))}</span></span>
                </div>
                ${ev.date ? `<span class="j-chip">${escapeHtml(ev.date)}</span>` : ""}
              </div>
              <h3 class="j-ev-title" dir="auto">${escapeHtml(loc(ev.title))}</h3>
              <p class="j-ev-url">${ev.url ? `<span class="j-code" dir="ltr">${escapeHtml(ev.url)}</span>` : (ev.proposedUrl ? escapeHtml(tt("proposedHint", { url: ev.proposedUrl })) : `<em>${escapeHtml(t("noUrl"))}</em>`)}</p>
              ${ev.quote ? `<blockquote dir="auto">${escapeHtml(loc(ev.quote))}</blockquote>` : ""}
              ${citing.length ? `<div class="j-chip-row j-citing-row"><span class="j-sec-note">${escapeHtml(t("citingClaimsLabel"))}:</span>${citing.map((c) => `<button class="j-ref-chip" type="button" data-open-rec="${escapeHtml(c.lid)}:${escapeHtml(c.rid)}">${escapeHtml(c.rid)}</button>`).join("")}</div>` : ""}
              <details class="j-more-opts j-ev-details">
                <summary>${ICONS.chevDown}<span>${escapeHtml(t("evDetailsToggle"))}</span></summary>
                <dl class="j-ev-facts">
                  <div><dt>${escapeHtml(t("designLabel"))}</dt><dd dir="auto">${escapeHtml(loc(ev.design) || t("notProvided"))}</dd></div>
                  <div><dt>${escapeHtml(t("limitsLabel"))}</dt><dd dir="auto">${escapeHtml(loc(ev.limits) || t("notProvided"))}</dd></div>
                  <div><dt>${escapeHtml(t("counterLabel"))}</dt><dd dir="auto">${escapeHtml(loc(ev.counter) || t("notProvided"))}</dd></div>
                </dl>
              </details>
              ${ev.status !== "verified" ? `<p class="j-sec-note">${escapeHtml(t("unsourcedChoiceNote"))}</p>` : ""}
              <div class="j-btn-row">
                ${ev.status !== "verified" ? `<button class="j-btn" data-size="sm" data-variant="primary" type="button" data-ev-verify="${escapeHtml(ev.id)}">${escapeHtml(t("verifyBtn"))}</button>` : ""}
                ${ev.status !== "waived" && ev.status !== "verified" ? `<button class="j-btn" data-size="sm" type="button" data-ev-act="${escapeHtml(ev.id)}:waived">${escapeHtml(t("waiveBtn"))}</button>` : ""}
                ${ev.status !== "disputed" ? `<button class="j-btn" data-size="sm" data-variant="danger" type="button" data-ev-act="${escapeHtml(ev.id)}:disputed">${escapeHtml(t("disputeBtn"))}</button>` : ""}
                ${ev.status !== "unverified" ? `<button class="j-btn" data-size="sm" type="button" data-ev-act="${escapeHtml(ev.id)}:unverified">${escapeHtml(t("reopenBtn"))}</button>` : ""}
              </div>
            </article>`;
        }).join("")}
        ${missing.map((id) => {
          const kept = unsourced.has(id);
          const tone = kept ? "signal" : "warn";
          return `
            <article class="j-card j-ev-card" data-tone="${tone}">
              <div class="j-ev-top">
                <div class="j-chip-row">
                  <span class="j-rec-id">${escapeHtml(id)}</span>
                  <span class="j-status" data-tone="${tone}"><span class="j-status-shape"></span><span>${escapeHtml(t("ev_missing"))}</span></span>
                  ${kept ? `<span class="j-chip">${escapeHtml(t("ev_waived"))}</span>` : ""}
                </div>
              </div>
              ${gate.waivable ? `<p class="j-sec-note">${escapeHtml(t("unsourcedChoiceNote"))}</p>` : ""}
              ${gate.waivable
                ? `<div class="j-btn-row">
                <button class="j-btn" data-size="sm" type="button" data-unsourced-ref="${escapeHtml(id)}">${escapeHtml(t(kept ? "reopenBtn" : "waiveBtn"))}</button>
              </div>`
                : `<p class="j-sec-note">${escapeHtml(t("missingSourceFix"))}</p>`}
            </article>`;
        }).join("")}
      </div>
      ${(a.notes || []).length
        ? `<div class="j-notes-wrap">
            <h3 class="j-title j-notes-title">${escapeHtml(t("notesHeading"))}</h3>
            ${a.notes.map((n) => `
              <div class="j-note" data-tone="${n.disposition === "resolved" ? "ok" : "warn"}">
                <div class="j-note-top">
                  <strong dir="auto">${escapeHtml(loc(n.title))}</strong>
                  <span class="j-chip" data-tone="${n.disposition === "resolved" ? "ok" : "warn"}">${escapeHtml(t(`disp_${n.disposition}`))}</span>
                </div>
                <p class="j-note-body" dir="auto">${escapeHtml(loc(n.detail))}</p>
                <div class="j-btn-row">
                  <button class="j-btn" data-size="sm" type="button" data-note-toggle="${escapeHtml(n.id)}">${escapeHtml(n.disposition === "open" ? t("resolveNoteBtn") : t("reopenNoteBtn"))}</button>
                </div>
              </div>`).join("")}
          </div>`
        : ""}`;
  }

  return `
    ${a.isExample
      ? `<div class="j-note j-example-banner" data-tone="signal">
          <strong>${escapeHtml(t("exampleBanner"))}</strong>
          <div class="j-btn-row">
            ${state.exampleWorkspaceId ? `<button class="j-btn" data-size="sm" type="button" id="btnBackToAnalysis">${escapeHtml(t("backToAnalysis"))}</button>` : ""}
            <button class="j-btn" data-size="sm" data-variant="primary" type="button" id="btnAskOwn"><span>${escapeHtml(t("askOwnCta"))}</span>${ICONS.arrow}</button>
          </div>
        </div>`
      : ""}
    ${state.importBanner?.kind === "ok"
      ? `<div class="j-note" data-tone="ok" role="status"><span>${escapeHtml(state.importBanner.msg)}</span></div>`
      : ""}
    ${renderSkippedImport(a, t)}
    ${openMissing
      ? `<div class="j-note" data-tone="warn" role="status"><span>${escapeHtml(t("missingSourcesNotice"))}</span></div>`
      : ""}
    ${renderBrokenReferences(gate, t)}
    ${renderUnsourcedClaims(gate, t, loc)}

    <section class="j-card" data-tone="${statusTone}">
      <div class="j-glance-head">
        <div class="j-glance-title-wrap">
          <div class="j-status" data-tone="${statusTone}"><span class="j-status-shape"></span><span>${escapeHtml(statusText)}</span></div>
          <h2 class="j-headline j-glance-title" dir="auto">${escapeHtml(loc(a.subject.title))}</h2>
          <p class="j-sec-note" dir="auto">${escapeHtml(loc(a.subject.question))}</p>
        </div>
        <div class="j-btn-row">
          ${canRepair ? `<button class="j-btn" data-size="sm" type="button" id="btnOpenRepair">${escapeHtml(t("nextFixBtn"))}</button>` : ""}
          <button class="j-btn" data-variant="primary" type="button" id="btnGoP3"><span>${escapeHtml(t("nextExportBtn"))}</span>${ICONS.arrow}</button>
        </div>
      </div>

      <div class="j-glance-grid">
        <div class="j-glance-cell"><h3>${escapeHtml(t("findingLabel"))}</h3><p dir="auto">${escapeHtml(loc(a.subject.thesis) || loc(a.aiSelfClaim))}</p></div>
        <div class="j-glance-cell"><h3>${escapeHtml(t("whoWantsLabel"))}</h3><p dir="auto">${escapeHtml(loc(a.subject.whoWantsWhat) || "—")}</p></div>
        <div class="j-glance-cell"><h3>${escapeHtml(t("changeMindLabel"))}</h3><p dir="auto">${escapeHtml(loc(a.subject.whatChangesIt) || "—")}</p></div>
      </div>
    </section>

    <div class="j-lens-interchange" id="lensInterchange"></div>
    ${mapHtml}

    <section class="j-card">
      <div class="j-tabs" role="tablist">
        <button class="j-tab" role="tab" type="button" id="tabCaseBtn" aria-controls="exploreTabPanel" data-tab="case" aria-selected="${state.activeTab === "case"}">${escapeHtml(t("tabCase"))}</button>
        <button class="j-tab" role="tab" type="button" id="tabConnBtn" aria-controls="exploreTabPanel" data-tab="connections" aria-selected="${state.activeTab === "connections"}">${escapeHtml(t("tabConn"))}</button>
        <button class="j-tab" role="tab" type="button" id="tabEvBtn" aria-controls="exploreTabPanel" data-tab="evidence" aria-selected="${state.activeTab === "evidence"}">${escapeHtml(t("tabEvidence"))}${evidenceCount}</button>
      </div>
      <div id="exploreTabPanel" role="tabpanel">${tabBody}</div>
    </section>`;
}

export function bindPhaseExploreEvents(state, {
  $, render, renderMain, openInspector, openRepair, saveReview, clearWorkspaceSelection, reopenExampleWorkspace,
}) {
  const backP1 = $("btnBackP1");
  if (backP1) backP1.onclick = () => { state.phase = 1; render(); };

  const backToAnalysis = $("btnBackToAnalysis");
  if (backToAnalysis) backToAnalysis.onclick = reopenExampleWorkspace;

  const askOwn = $("btnAskOwn");
  if (askOwn) {
    askOwn.onclick = () => {
      clearWorkspaceSelection();
      state.phase = 1;
      state.analysis = null;
      state.topic = "";
      state.answerText = "";
      state.humanApproved = false;
      state.importBanner = null;
      render();
    };
  }

  const allL = $("btnAllLayers");
  if (allL) allL.onclick = () => { state.selectedLayer = "all"; render(); };

  document.querySelectorAll("[data-map-layer]").forEach((b) => {
    b.onclick = () => {
      state.selectedLayer = state.selectedLayer === b.dataset.mapLayer ? "all" : b.dataset.mapLayer;
      render();
    };
  });

  document.querySelectorAll("[data-tab]").forEach((b) => {
    b.onclick = () => {
      state.activeTab = b.dataset.tab;
      render();
    };
  });

  const cf = $("inpCaseFilter");
  if (cf) {
    cf.oninput = (e) => {
      state.searchFilter = e.target.value;
      renderMain();
      const nextCf = $("inpCaseFilter");
      if (nextCf) {
        nextCf.focus();
        nextCf.setSelectionRange(nextCf.value.length, nextCf.value.length);
      }
    };
  }

  document.querySelectorAll("[data-clear-filter]").forEach((b) => {
    b.onclick = () => { state.searchFilter = ""; render(); };
  });

  document.querySelectorAll("[data-conn-filter]").forEach((b) => {
    b.onclick = () => { state.connFilter = b.dataset.connFilter; render(); };
  });

  document.querySelectorAll("[data-open-rec]").forEach((el) => {
    const open = () => {
      const [lid, rid] = el.dataset.openRec.split(":");
      openInspector("record", rid, lid, el);
    };
    el.onclick = open;
    if (el.tagName.toLowerCase() === "g") {
      el.onkeydown = (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          open();
        }
      };
    }
  });

  document.querySelectorAll("[data-open-ev]").forEach((b) => {
    b.onclick = () => openInspector("evidence", b.dataset.openEv, null, b);
  });
  document.querySelectorAll("[data-ev-verify]").forEach((b) => {
    b.onclick = () => openInspector("evidence", b.dataset.evVerify, null, b);
  });
  document.querySelectorAll("[data-ev-act]").forEach((b) => {
    b.onclick = async () => {
      const separator = b.dataset.evAct.lastIndexOf(":");
      const eid = b.dataset.evAct.slice(0, separator);
      const st = b.dataset.evAct.slice(separator + 1);
      const ev = state.analysis?.evidence.find((x) => x.id === eid);
      if (!ev) return;
      ev.status = st;
      state.humanApproved = false;
      await saveReview();
      render();
    };
  });
  document.querySelectorAll("[data-note-toggle]").forEach((b) => {
    b.onclick = async () => {
      const n = state.analysis?.notes.find((x) => x.id === b.dataset.noteToggle);
      if (!n) return;
      n.disposition = n.disposition === "open" ? "resolved" : "open";
      state.humanApproved = false;
      await saveReview();
      render();
    };
  });
  document.querySelectorAll("[data-unsourced-ref]").forEach((b) => {
    b.onclick = async () => {
      const { analysis } = state;
      const id = b.dataset.unsourcedRef;
      const unsourced = analysis.unsourcedRefs || [];
      b.disabled = true;
      analysis.unsourcedRefs = unsourced.includes(id) ? unsourced.filter((ref) => ref !== id) : [...unsourced, id];
      state.humanApproved = false;
      await saveReview();
      render();
    };
  });

  const rep1 = $("btnOpenRepair");
  if (rep1) rep1.onclick = () => openRepair(rep1);
  const rep2 = $("btnOpenRepair2");
  if (rep2) rep2.onclick = () => openRepair(rep2);
  const goP3 = $("btnGoP3");
  if (goP3) goP3.onclick = () => { state.phase = 3; render(); };
}

/* Phase 1 (Ask): Topic starters, setup guide rail, 1-pass prompt, and tolerant JSON import. */

import { LAYER_META, extractJsonTolerant } from "../core/mvp-parser.js";
import { buildContinuePrompt, buildGeneratedPrompt } from "../core/mvp-prompts.js";
import { escapeHtml } from "../core/mvp-export.js";
import { WorkspaceStorageError } from "../core/workspace-storage.js";
import { ICONS, TOPIC_STARTERS } from "./topic-starters.js";

function askPrompt(state, t) {
  const prompt = buildGeneratedPrompt({
    topic: state.topic,
    context: state.context,
    lens: state.lens,
    analysisLang: state.analysisLang,
    depth: state.depth,
    sourceAccess: state.sourceAccess,
    suppliedSources: state.suppliedSources,
    layerMeta: LAYER_META,
  });
  return state.handoff ? `${prompt}\n\n${t("lensHandoffPrompt")} ${JSON.stringify(state.handoff.topic)}` : prompt;
}

export function renderPhaseAsk(state, { t, tt, loc, casesLabel, caseCount }) {
  const promptText = askPrompt(state, t);

  const b = state.importBanner;
  const bannerHtml = b
    ? `<div class="j-note" data-tone="${b.kind === "error" ? "crit" : b.kind === "ok" ? "ok" : "warn"}" role="alert">
        <div class="j-status" data-tone="${b.kind === "error" ? "crit" : b.kind === "ok" ? "ok" : "warn"}">
          <span class="j-status-shape"></span><span>${escapeHtml(b.title)}</span>
        </div>
        <p class="j-banner-msg">${escapeHtml(b.msg)}</p>
        ${b.continuePrompt
          ? `<div class="j-btn-row">
              <button class="j-btn" data-size="sm" data-variant="primary" type="button" id="btnCopyContinue">${ICONS.copy}<span>${escapeHtml(t("copyContinueBtn"))}</span></button>
              <button class="j-btn" data-size="sm" type="button" id="btnBannerSample">${escapeHtml(t("loadSampleBtn"))}</button>
            </div>`
          : ""}
        ${b.kind === "error"
          ? `<div class="j-btn-row"><button class="j-btn" data-size="sm" type="button" id="btnBannerSample">${escapeHtml(t("loadSampleBtn"))}</button></div>`
          : ""}
      </div>`
    : "";

  const answerDir = state.answerText.trim() ? "ltr" : t("dir");

  return `
    <section class="j-platform-sec j-hero-sec">
      <div class="j-hero-row">
        <div class="j-hero-copy">
          <h2 class="j-display">${escapeHtml(t("welcomeTitle"))}</h2>
          <p class="j-hero-sub">${escapeHtml(t("welcomeSub"))}</p>
        </div>
        <button class="j-btn" type="button" id="btnSeeExample"><span>${escapeHtml(t("seeExampleCta"))}</span>${ICONS.arrow}</button>
      </div>
      <div class="j-starter-block">
        <span class="j-label">${escapeHtml(t("starterTitle"))}</span>
        <div class="j-starter-grid">
          ${TOPIC_STARTERS.map((st) => `
            <button type="button" class="j-starter-item" data-starter-id="${escapeHtml(st.id)}" style="--j-line-color:${st.color}">
              <span class="j-starter-meta"><span class="j-starter-ring"></span><span>${escapeHtml(st.lens === "strategic" ? t("lensStrategic") : t("lensBio"))} · ${st.stations}</span></span>
              <strong>${escapeHtml(loc(st.title))}</strong>
              <span class="j-starter-ctx">${escapeHtml(loc(st.context))}</span>
            </button>
          `).join("")}
        </div>
      </div>
    </section>

    <div class="j-setup-layout">
      <aside class="j-guide-rail">
        <div class="j-mascot-speech">
          <img src="assets/jarbou3i-mascot-192.png" width="52" height="52" decoding="sync" alt="" />
          <p class="j-guide-text">${escapeHtml(t("mascotHint"))}</p>
        </div>
        <button class="j-btn" data-size="sm" ${caseCount === null ? "" : `data-case-count="${caseCount}"`} type="button" id="btnAskOpenLib" aria-haspopup="dialog" aria-controls="casesDialog">${escapeHtml(casesLabel)}</button>
        <div class="j-rail-note">
          ${ICONS.lock}
          <div>
            <strong class="j-rail-title">${escapeHtml(t("railLocalTitle"))}</strong>
            <p class="j-rail-body">${escapeHtml(t("railLocalBody"))}</p>
          </div>
        </div>
      </aside>

      <div>
        <section class="j-platform-sec" data-tone="${state.topicError ? "crit" : "idle"}">
          ${state.handoff ? `<div class="j-note" data-tone="signal" id="lensHandoffNote">
            <p class="j-note-body">${escapeHtml(t("lensHandoffReady"))}</p>
            <button class="j-btn" data-size="sm" type="button" id="btnCancelLensHandoff">${escapeHtml(t("lensCancelHandoff"))}</button>
          </div>` : ""}
          <h2 class="j-headline j-sec-head">${escapeHtml(t("step1Heading"))}</h2>
          <div class="j-field">
            <label for="inpTopic">${escapeHtml(t("topicLabel"))}</label>
            <input class="j-input" id="inpTopic" type="text" value="${escapeHtml(state.topic)}" placeholder="${escapeHtml(t("topicPh"))}" aria-invalid="${state.topicError}" />
            ${state.topicError ? `<div class="j-error-text" role="alert">${ICONS.alert}<span>${escapeHtml(t("topicErr"))}</span></div>` : ""}
          </div>

          <fieldset class="j-fieldset">
            <legend class="j-legend">${escapeHtml(t("modelLabel"))}</legend>
            <div class="j-choice-grid" id="lensChoiceGroup">
              <label class="j-choice-card" data-selected="${state.lens === "strategic"}">
                <input type="radio" name="lensChoice" value="strategic" ${state.lens === "strategic" ? "checked" : ""} />
                <span><strong>${escapeHtml(t("lensStrategic"))}</strong><span class="j-choice-desc">${escapeHtml(t("lensStrategicDesc"))}</span></span>
              </label>
              <label class="j-choice-card" data-selected="${state.lens === "biopolitical"}">
                <input type="radio" name="lensChoice" value="biopolitical" ${state.lens === "biopolitical" ? "checked" : ""} />
                <span><strong>${escapeHtml(t("lensBio"))}</strong><span class="j-choice-desc">${escapeHtml(t("lensBioDesc"))}</span></span>
              </label>
            </div>
          </fieldset>

          <details class="j-more-opts" ${state.moreOptsOpen ? "open" : ""}>
            <summary>${ICONS.chevDown}<span>${escapeHtml(t("moreOpts"))}</span></summary>
            <div class="j-field">
              <label for="inpContext">${escapeHtml(t("contextLabel"))}</label>
              <input class="j-input" id="inpContext" type="text" value="${escapeHtml(state.context)}" />
            </div>
            <div class="j-opts-grid">
              <div class="j-field">
                <label for="selAnalysisLang">${escapeHtml(t("analysisLangLabel"))}</label>
                <select class="j-input j-select" id="selAnalysisLang">
                  <option value="ar" ${state.analysisLang === "ar" ? "selected" : ""}>${escapeHtml(t("langOptAr"))}</option>
                  <option value="en" ${state.analysisLang === "en" ? "selected" : ""}>${escapeHtml(t("langOptEn"))}</option>
                  <option value="fr" ${state.analysisLang === "fr" ? "selected" : ""}>${escapeHtml(t("langOptFr"))}</option>
                </select>
              </div>
              <div class="j-field">
                <label for="selDepth">${escapeHtml(t("depthLabel"))}</label>
                <select class="j-input j-select" id="selDepth">
                  <option value="focused" ${state.depth === "focused" ? "selected" : ""}>${escapeHtml(t("depthFocused"))}</option>
                  <option value="expert" ${state.depth === "expert" ? "selected" : ""}>${escapeHtml(t("depthExpert"))}</option>
                </select>
              </div>
            </div>
            <fieldset class="j-fieldset">
              <legend class="j-legend">${escapeHtml(t("srcModeLabel"))}</legend>
              <div class="j-choice-grid" id="srcChoiceGroup">
                <label class="j-choice-card" data-selected="${state.sourceAccess === "none"}"><input type="radio" name="srcAccess" value="none" ${state.sourceAccess === "none" ? "checked" : ""} /><span><strong>${escapeHtml(t("srcNone"))}</strong></span></label>
                <label class="j-choice-card" data-selected="${state.sourceAccess === "provided"}"><input type="radio" name="srcAccess" value="provided" ${state.sourceAccess === "provided" ? "checked" : ""} /><span><strong>${escapeHtml(t("srcProvided"))}</strong></span></label>
                <label class="j-choice-card" data-selected="${state.sourceAccess === "web"}"><input type="radio" name="srcAccess" value="web" ${state.sourceAccess === "web" ? "checked" : ""} /><span><strong>${escapeHtml(t("srcWeb"))}</strong></span></label>
              </div>
            </fieldset>
            ${state.sourceAccess === "provided"
              ? `<div class="j-sources-box">
                  <div class="j-sources-head">
                    <span class="j-label">${escapeHtml(t("yourSources"))} (${state.suppliedSources.length})</span>
                    <button class="j-btn" data-size="sm" type="button" id="btnAddSrc">+ ${escapeHtml(t("addSourceBtn"))}</button>
                  </div>
                  ${state.suppliedSources.map((s, idx) => `
                    <div class="j-note j-source-row" data-tone="idle">
                      <div class="j-source-fields">
                        <div class="j-field">
                          <label for="sourceTitle${idx}">${escapeHtml(t("sourceTitle"))}</label>
                          <input class="j-input" id="sourceTitle${idx}" data-src-index="${idx}" data-src-field="title" value="${escapeHtml(s.title)}" />
                        </div>
                        <div class="j-field">
                          <label for="sourceUrl${idx}">${escapeHtml(t("sourceUrlLabel"))}</label>
                          <input class="j-input" id="sourceUrl${idx}" data-src-index="${idx}" data-src-field="url" type="url" dir="ltr" value="${escapeHtml(s.url)}" />
                        </div>
                        <div class="j-field">
                          <label for="sourceExcerpt${idx}">${escapeHtml(t("sourceExcerpt"))}</label>
                          <textarea class="j-input j-textarea" id="sourceExcerpt${idx}" data-src-index="${idx}" data-src-field="excerpt" rows="2">${escapeHtml(s.excerpt)}</textarea>
                        </div>
                      </div>
                      <button class="j-btn" data-size="icon" data-variant="ghost" type="button" data-rm-src="${idx}" aria-label="${escapeHtml(t("closeAria"))}">${ICONS.close}</button>
                    </div>`).join("")}
                </div>`
              : ""}
          </details>
        </section>

        <section class="j-platform-sec">
          <h2 class="j-title j-sec-subhead">${escapeHtml(t("step2Heading"))}</h2>
          <p class="j-sec-note">${escapeHtml(t("step2Note"))}</p>
          <pre class="j-textarea j-code j-prompt-pre" dir="ltr" id="promptOut">${escapeHtml(promptText)}</pre>
          <div class="j-btn-row"><button class="j-btn" data-variant="primary" type="button" id="btnCopyPrompt">${ICONS.copy}<span>${escapeHtml(t("copyPromptBtn"))}</span></button></div>
        </section>

        <section class="j-platform-sec">
          <h2 class="j-title j-sec-subhead">${escapeHtml(t("step3Heading"))}</h2>
          <div class="j-field">
            <label class="j-sr-only" for="inpAnswer">${escapeHtml(t("step3Heading"))}</label>
            <textarea class="j-input j-textarea j-code" id="inpAnswer" rows="6" dir="${answerDir}" placeholder="${escapeHtml(t("importPh"))}">${escapeHtml(state.answerText)}</textarea>
          </div>
          ${bannerHtml}
          <div class="j-btn-row"><button class="j-btn" data-variant="primary" type="button" id="btnRunImport" ${state.importing ? "disabled" : ""}><span>${escapeHtml(t("importBtn"))}</span>${ICONS.arrow}</button></div>
        </section>
      </div>
    </div>`;
}

export function bindPhaseAskEvents(state, {
  $, t, tt, loc, render, loadExample, showToast, copyText, importAnalysis, persistSettings, openCases,
  clearLensHandoff, changeHandoffInputs, cancelLensHandoff,
}) {
  const casesButton = $("btnAskOpenLib");
  casesButton.onclick = () => openCases(casesButton);

  const seeEx = $("btnSeeExample");
  if (seeEx) seeEx.onclick = () => loadExample(seeEx);
  const cancelHandoff = $("btnCancelLensHandoff");
  if (cancelHandoff) cancelHandoff.onclick = cancelLensHandoff;

  document.querySelectorAll("[data-starter-id]").forEach((b) => {
    b.onclick = () => {
      const st = TOPIC_STARTERS.find((x) => x.id === b.dataset.starterId);
      if (!st) return;
      clearLensHandoff();
      state.lens = st.lens;
      state.topic = loc(st.title);
      state.context = loc(st.context);
      state.topicError = false;
      render();
      showToast(t("savedToast"));
    };
  });

  const refreshPrompt = () => {
    const out = $("promptOut");
    if (out) out.textContent = askPrompt(state, t);
  };

  const inpT = $("inpTopic");
  if (inpT) {
    inpT.oninput = (e) => {
      state.topic = e.target.value;
      state.topicError = false;
      changeHandoffInputs();
      refreshPrompt();
    };
  }
  const inpC = $("inpContext");
  if (inpC) {
    inpC.oninput = (e) => {
      state.context = e.target.value;
      refreshPrompt();
    };
  }
  const moreOpts = document.querySelector(".j-more-opts");
  if (moreOpts) {
    moreOpts.ontoggle = () => {
      state.moreOptsOpen = moreOpts.open;
    };
  }
  const selAL = $("selAnalysisLang");
  if (selAL) selAL.onchange = (e) => { state.analysisLang = e.target.value; persistSettings(); render(); };
  const selD = $("selDepth");
  if (selD) selD.onchange = (e) => { state.depth = e.target.value; render(); };
  document.querySelectorAll('input[name="lensChoice"]').forEach((r) => {
    r.onchange = (e) => { state.lens = e.target.value; changeHandoffInputs(); render(); };
  });
  document.querySelectorAll('input[name="srcAccess"]').forEach((r) => {
    r.onchange = (e) => { state.sourceAccess = e.target.value; render(); };
  });

  const addSrc = $("btnAddSrc");
  if (addSrc) {
    addSrc.onclick = () => {
      state.suppliedSources.push({ title: "", url: "", excerpt: "" });
      render();
      $(`sourceTitle${state.suppliedSources.length - 1}`)?.focus();
    };
  }
  document.querySelectorAll("[data-src-field]").forEach((field) => {
    field.oninput = () => {
      state.suppliedSources[Number(field.dataset.srcIndex)][field.dataset.srcField] = field.value;
      refreshPrompt();
    };
  });
  document.querySelectorAll("[data-rm-src]").forEach((b) => {
    b.onclick = () => {
      state.suppliedSources.splice(Number(b.dataset.rmSrc), 1);
      render();
    };
  });

  const copyP = $("btnCopyPrompt");
  if (copyP) {
    copyP.onclick = () => {
      if (state.topic.trim().length < 8) {
        state.topicError = true;
        render();
        $("inpTopic")?.focus();
        return;
      }
      copyText($("promptOut")?.textContent || "");
      showToast(t("copiedToast"));
    };
  }

  const inpA = $("inpAnswer");
  if (inpA) {
    inpA.oninput = (e) => {
      state.answerText = e.target.value;
      inpA.dir = state.answerText.trim() ? "ltr" : t("dir");
    };
  }

  const runImp = $("btnRunImport");
  if (runImp) {
    runImp.onclick = async () => {
      if (state.importing) return;
      state.importing = true;
      runImp.disabled = true;
      try {
        const res = extractJsonTolerant(state.answerText);
        if (!res.ok && res.truncated) {
          state.importBanner = { kind: "warn", title: t("importCutoffTitle"), msg: t("importCutoffBody"), continuePrompt: true };
          return;
        }
        if (!res.ok) throw new Error(res.error);
        await importAnalysis(res.data);
        state.importBanner = res.repairs
          ? { kind: "ok", title: t("savedToast"), msg: tt("importRecovered", { n: res.repairs }) }
          : null;
      } catch (error) {
        if (error instanceof WorkspaceStorageError && error.code !== "WORKSPACE_EXISTS") {
          state.importBanner = null;
          showToast(t(error.code === "PAIR_UNAVAILABLE" ? "lensPartnerUnavailable" :
            error.code === "WRITE_CONFLICT" ? "workspaceChangedInAnotherTab" : "workspaceSaveError"), "crit");
          return;
        }
        state.importBanner = { kind: "error", title: t("importErrTitle"), msg: t(
          error?.code === "WORKSPACE_EXISTS" ? "workspaceConflict" : "importErrBody",
        ) };
      } finally {
        state.importing = false;
        render();
      }
    };
  }

  const cpCont = $("btnCopyContinue");
  if (cpCont) {
    cpCont.onclick = () => {
      copyText(buildContinuePrompt());
      showToast(t("copiedToast"));
    };
  }
  const bSamp = $("btnBannerSample");
  if (bSamp) bSamp.onclick = () => loadExample(bSamp);
}

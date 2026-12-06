/* Jarbou3i Model v0.1.0 — modular application composition root. */

import ar from "./locales/ar.js";
import en from "./locales/en.js";
import fr from "./locales/fr.js";
import { createPlatformRuntime } from "./core/platform-runtime.js";
import { LAYER_META } from "./core/mvp-parser.js";
import { buildGeneratedPrompt } from "./core/mvp-prompts.js";
import { createStrategicLensAdapter } from "./lenses/strategic/adapter.js";
import { createBiopoliticalLensAdapter } from "./lenses/biopolitical/adapter.js";
import { cloneSample } from "./features/topic-starters.js";
import { bindPhaseAskEvents, renderPhaseAsk } from "./features/phase-ask.js";
import { bindPhaseExploreEvents, renderPhaseExplore } from "./features/phase-explore.js";
import { bindPhaseExportEvents, renderPhaseExport } from "./features/phase-export.js";
import { createDialogsController } from "./features/mvp-dialogs.js";

const I18N = { ar, en, fr };
const SETTINGS_KEY = "jarbou3i-model-settings";
const $ = (id) => document.getElementById(id);

const metaVersion = document.querySelector('meta[name="app-version"]')?.getAttribute("content") || "0.1.0";

const makeLensServices = (lensId) => ({
  buildPrompt: (options = {}) => buildGeneratedPrompt({
    topic: state.topic,
    context: state.context,
    lens: lensId,
    analysisLang: state.analysisLang,
    depth: state.depth,
    sourceAccess: state.sourceAccess,
    suppliedSources: state.suppliedSources,
    layerMeta: LAYER_META,
    ...options,
  }),
  createSample: ({ lang = state.uiLang } = {}) => cloneSample(lensId, lang),
  renderEngineNav: () => renderMain(),
  renderReview: () => renderMain(),
});

const PLATFORM = createPlatformRuntime({
  settingsKey: SETTINGS_KEY,
  localization: {
    catalogs: I18N,
    supportedLanguages: ["ar", "en", "fr"],
    fallbackLanguage: "ar",
  },
  regions: {
    shell: syncChrome,
    phase: renderMain,
  },
  adapters: [
    createStrategicLensAdapter(makeLensServices("strategic")),
    createBiopoliticalLensAdapter(makeLensServices("biopolitical")),
  ],
});

const activeLensAdapter = (lens = state.lens) => PLATFORM.registry.get(lens);

const state = {
  uiLang: PLATFORM.bootSettings.lang || "ar",
  theme: PLATFORM.bootSettings.theme || "light",
  phase: 1,
  lens: "strategic",
  topic: "",
  context: "",
  analysisLang: PLATFORM.bootSettings.analysisLang || PLATFORM.bootSettings.lang || "ar",
  depth: "focused",
  sourceAccess: "none",
  moreOptsOpen: false,
  suppliedSources: [
    {
      title: "EU Chips Act Regulation (EU) 2023/1781",
      url: "https://eur-lex.europa.eu/eli/reg/2023/1781/oj",
      excerpt: "Establishes €43B framework for first-of-a-kind European fabs.",
    },
  ],
  topicError: false,
  answerText: "",
  importBanner: null,
  analysis: null,
  activeTab: "case",
  selectedLayer: "all",
  searchFilter: "",
  connFilter: "all",
  humanApproved: false,
  repairPatchText: "",
  lastTrigger: null,
};

const t = (k) => (I18N[state.uiLang] && I18N[state.uiLang][k]) || I18N.en[k] || k;
const tt = (k, vars = {}) => t(k).replace(/\{(\w+)\}/g, (m, key) => (vars[key] !== undefined ? String(vars[key]) : m));
const loc = (v) => (v && typeof v === "object" && !Array.isArray(v)) ? (v[state.uiLang] || v.en || "") : (v || "");

function persistSettings() {
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify({
      lang: state.uiLang,
      analysisLang: state.analysisLang,
      theme: state.theme,
    }));
  } catch {
    // Ignore storage quota or restricted-mode errors for UI preferences.
  }
}

let toastTimer = null;
function showToast(msg, tone = "") {
  const el = $("toast");
  if (!el) return;
  el.textContent = msg;
  el.dataset.open = "true";
  if (tone) el.dataset.tone = tone;
  else el.removeAttribute("data-tone");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.dataset.open = "false";
  }, 2600);
}

function copyText(value) {
  if (navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(String(value || "")).catch(() => {});
  }
}

function bindRadioGroupKeyboard(container, onSelect) {
  if (!container) return;
  container.addEventListener("keydown", (e) => {
    const radios = [...container.querySelectorAll('[role="radio"]')];
    const idx = radios.indexOf(document.activeElement);
    if (idx === -1) return;
    const isRtl = t("dir") === "rtl";
    let next = -1;
    if (e.key === "ArrowRight") next = (idx + (isRtl ? -1 : 1) + radios.length) % radios.length;
    else if (e.key === "ArrowLeft") next = (idx + (isRtl ? 1 : -1) + radios.length) % radios.length;
    else if (e.key === "ArrowDown") next = (idx + 1) % radios.length;
    else if (e.key === "ArrowUp") next = (idx - 1 + radios.length) % radios.length;
    if (next >= 0) {
      e.preventDefault();
      radios[next].focus();
      onSelect(radios[next]);
    }
  });
}

function syncChrome() {
  const root = document.documentElement;
  root.lang = state.uiLang;
  root.dir = t("dir");
  root.dataset.theme = state.theme;

  $("skipLink").textContent = t("skipToMain");
  $("tAppTitle").textContent = t("appTitle");
  $("tAppSubtitle").textContent = t("appSubtitle");
  document.title = `Jarbou3i — ${t("appTitle")}`;
  $("langSeg").setAttribute("aria-label", t("langAria"));
  $("btnMenu").setAttribute("aria-label", t("menuAria"));
  $("phaseBar").setAttribute("aria-label", t("phaseBarAria"));
  $("tThemeLabel").textContent = t("themeLabel");
  $("btnThemeLight").textContent = t("themeLight");
  $("btnThemeDark").textContent = t("themeDark");
  $("btnThemeLight").setAttribute("aria-checked", String(state.theme === "light"));
  $("btnThemeLight").tabIndex = state.theme === "light" ? 0 : -1;
  $("btnThemeDark").setAttribute("aria-checked", String(state.theme === "dark"));
  $("btnThemeDark").tabIndex = state.theme === "dark" ? 0 : -1;
  $("btnMenuExample").textContent = t("exploreExampleBtn");
  $("btnMenuCouncil").textContent = t("councilBtn");
  $("tMenuVersion").textContent = `v${metaVersion}`;

  $("tPhase1").textContent = t("phase1");
  $("tPhase2").textContent = t("phase2");
  $("tPhase3").textContent = t("phase3");
  $("tPhaseSummary").textContent = t("phaseSummary");

  [$("btnCloseInsp"), $("btnCloseRepair"), $("btnCloseCouncil")].forEach((b) => {
    if (b) b.setAttribute("aria-label", t("closeAria"));
  });

  document.querySelectorAll("#langSeg button").forEach((b) => {
    const active = b.dataset.lang === state.uiLang;
    b.setAttribute("aria-checked", String(active));
    b.tabIndex = active ? 0 : -1;
  });

  document.querySelectorAll("#phaseNav .j-phase-pill").forEach((b) => {
    const p = Number(b.dataset.phase);
    if (p === state.phase) b.setAttribute("aria-current", "step");
    else b.removeAttribute("aria-current");
    b.dataset.done = String((p === 1 && Boolean(state.analysis)) || (p === 2 && Boolean(state.humanApproved)));
  });

  $("conn12").dataset.ridden = String(state.phase >= 2 || Boolean(state.analysis));
  $("conn23").dataset.ridden = String(state.phase === 3 || Boolean(state.humanApproved));
}

let dialogs = null;

function loadExample() {
  state.analysis = activeLensAdapter().createSample({ lang: state.uiLang });
  state.importBanner = null;
  state.topicError = false;
  state.phase = 2;
  state.activeTab = "case";
  state.selectedLayer = "all";
  state.humanApproved = false;
  render();
}

function renderMain() {
  const host = $("regionHost");
  if (!host) return;
  PLATFORM.performance.measure(`render.phase${state.phase}`, () => {
    if (state.phase === 1) {
      host.innerHTML = renderPhaseAsk(state, { t, tt, loc });
      bindPhaseAskEvents(state, { $, t, tt, loc, render, loadExample, showToast, copyText });
    } else if (state.phase === 2) {
      host.innerHTML = renderPhaseExplore(state, { t, tt, loc });
      bindPhaseExploreEvents(state, {
        $,
        render,
        renderMain,
        openInspector: dialogs.openInspector,
        openRepair: dialogs.openRepair,
      });
    } else {
      host.innerHTML = renderPhaseExport(state, { t, tt, loc });
      bindPhaseExportEvents(state, { $, t, loc, appVersion: metaVersion, render, showToast });
    }
  });
}

function render() {
  PLATFORM.renderer.renderAll();
}

dialogs = createDialogsController(state, { $, t, tt, loc, render, showToast, copyText });

function setUiLanguage(lang) {
  state.uiLang = lang;
  state.analysisLang = lang;
  persistSettings();
  render();
}

document.querySelectorAll("#langSeg button").forEach((b) => {
  b.onclick = () => setUiLanguage(b.dataset.lang);
});
bindRadioGroupKeyboard($("langSeg"), (btn) => setUiLanguage(btn.dataset.lang));
bindRadioGroupKeyboard($("themeSeg"), (btn) => {
  state.theme = btn.id === "btnThemeDark" ? "dark" : "light";
  persistSettings();
  render();
});

document.querySelectorAll("#phaseNav .j-phase-pill").forEach((b) => {
  b.onclick = () => {
    state.phase = Number(b.dataset.phase);
    render();
  };
});

$("btnMenu").onclick = () => {
  const pop = $("displayMenu");
  const open = pop.hidden;
  pop.hidden = !open;
  $("btnMenu").setAttribute("aria-expanded", String(open));
};

document.addEventListener("click", (e) => {
  const pop = $("displayMenu");
  if (!pop.hidden && !e.target.closest(".j-menu-wrap")) {
    pop.hidden = true;
    $("btnMenu").setAttribute("aria-expanded", "false");
  }
});

$("btnThemeLight").onclick = () => { state.theme = "light"; persistSettings(); render(); };
$("btnThemeDark").onclick = () => { state.theme = "dark"; persistSettings(); render(); };
$("btnMenuExample").onclick = () => {
  $("displayMenu").hidden = true;
  $("btnMenu").setAttribute("aria-expanded", "false");
  loadExample();
};
$("btnMenuCouncil").onclick = () => {
  $("displayMenu").hidden = true;
  $("btnMenu").setAttribute("aria-expanded", "false");
  dialogs.openCouncil($("btnMenu"));
};

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !$("displayMenu").hidden) {
    $("displayMenu").hidden = true;
    $("btnMenu").setAttribute("aria-expanded", "false");
    $("btnMenu").focus();
  }
});

globalThis.Jarbou3iPlatformDiagnostics = Object.freeze({
  inspect: () => Object.freeze({
    appVersion: metaVersion,
    ...PLATFORM.inspect(),
  }),
});

PLATFORM.performance.measure("boot.initialize", () => {
  PLATFORM.renderer.renderAll();
});

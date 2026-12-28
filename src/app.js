/* Jarbou3i Model v0.1.0 — modular application composition root. */

import ar from "./locales/ar.js";
import en from "./locales/en.js";
import fr from "./locales/fr.js";
import { createPlatformRuntime } from "./core/platform-runtime.js";
import { LAYER_META, normalizeAnalysis, WORKBENCH_ANALYSIS_ARTIFACT } from "./core/mvp-parser.js";
import { buildGeneratedPrompt } from "./core/mvp-prompts.js";
import { createWorkbenchWorkspaces, isWorkspaceBundle } from "./core/mvp-workspace.js";
import { createStrategicLensAdapter } from "./lenses/strategic/adapter.js";
import { createBiopoliticalLensAdapter } from "./lenses/biopolitical/adapter.js";
import { cloneSample } from "./features/topic-starters.js";
import { bindPhaseAskEvents, renderPhaseAsk } from "./features/phase-ask.js";
import { bindPhaseExploreEvents, renderPhaseExplore } from "./features/phase-explore.js";
import { bindPhaseExportEvents, renderPhaseExport } from "./features/phase-export.js";
import { createDialogsController } from "./features/mvp-dialogs.js";
import { createOlderResearch } from "./features/older-research.js";
import { createSavedCases } from "./features/saved-cases.js";

const I18N = { ar, en, fr };
const SETTINGS_KEY = "jarbou3i-model-settings";
const TAB_WORKSPACE_KEY = "jarbou3i-tab-workspace";
const WORKSPACE_RESTORE_TIMEOUT_MS = 5000;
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
const workspaces = createWorkbenchWorkspaces();
let activeWorkspace = null;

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
  suppliedSources: [],
  topicError: false,
  answerText: "",
  importBanner: null,
  analysis: null,
  exampleWorkspaceId: null,
  activeTab: "case",
  selectedLayer: "all",
  searchFilter: "",
  connFilter: "all",
  humanApproved: false,
  repairPatchText: "",
  lastTrigger: null,
};

const askInputs = () => JSON.stringify([state.topic, state.context, state.answerText, state.suppliedSources]);
let savedAskInputs = askInputs();

const t = (k) => (I18N[state.uiLang] && I18N[state.uiLang][k]) || I18N.en[k] || k;
const tt = (k, vars = {}) => t(k).replace(/\{(\w+)\}/g, (m, key) => (vars[key] !== undefined ? String(vars[key]) : m));
const loc = (v) => String((v && typeof v === "object" && !Array.isArray(v))
  ? v[state.uiLang] || v.en || v.ar || v.fr || "" : v ?? "");

function persistSettings() {
  PLATFORM.settings.update({ lang: state.uiLang, analysisLang: state.analysisLang, theme: state.theme });
}

const toastTimers = new WeakMap();
function showToast(msg, tone = "") {
  const el = $("olderResearchDialog").open ? $("olderResearchToast") : $("toast");
  if (!el) return;
  el.textContent = msg;
  el.dataset.open = "true";
  if (tone) el.dataset.tone = tone;
  else el.removeAttribute("data-tone");
  clearTimeout(toastTimers.get(el));
  toastTimers.set(el, setTimeout(() => {
    el.dataset.open = "false";
  }, 2600));
}

let validatorPromise;
function loadValidator() {
  validatorPromise ??= (async () => {
    await import("./biopolitics-schema-validator.js");
    await import("./strategic-schema-validator.js");
    await import("./biopolitics-sample-i18n.js");
    await import("./core/provenance.js");
    await import("./biopolitics.js");
    const { biopoliticsIntegrity } = await import("./biopolitics-integrity.js");
    const { validateStrategicAnalysis } = await import("./strategic-integrity.js");
    return (payload, identity) => {
      const result = identity.lens_id === "strategic"
        ? validateStrategicAnalysis(payload)
        : biopoliticsIntegrity.validateImport(payload);
      return { valid: result.errors.length === 0 };
    };
  })();
  return validatorPromise;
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
  olderResearch.renderChrome();
  savedCases.renderChrome();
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

function loadExample(trigger) {
  if (state.importing) return;
  if (state.analysis && !state.analysis.isExample) {
    dialogs.openReplaceExample(trigger);
    return;
  }
  showExample();
}

function showExample() {
  state.exampleWorkspaceId = activeWorkspace?.workspace?.workspace_id ?? state.exampleWorkspaceId;
  activeWorkspace = null;
  state.analysis = activeLensAdapter().createSample({ lang: state.uiLang });
  state.importBanner = null;
  state.topicError = false;
  state.phase = 2;
  state.activeTab = "case";
  state.selectedLayer = "all";
  state.humanApproved = false;
  render();
}

function clearWorkspaceSelection() {
  activeWorkspace = null;
  if (state.exampleWorkspaceId) return;
  // Keep a standalone Ask empty in this tab without changing the device selection.
  try { window.sessionStorage.setItem(TAB_WORKSPACE_KEY, ""); } catch { /* Tab storage is unavailable. */ }
}

function forgetWorkspaceId(id) {
  if (PLATFORM.settings.read().activeWorkspaceId === id) PLATFORM.settings.update({ activeWorkspaceId: null });
  try {
    if (window.sessionStorage.getItem(TAB_WORKSPACE_KEY) === id) window.sessionStorage.setItem(TAB_WORKSPACE_KEY, "");
  } catch { /* Tab storage is unavailable. */ }
}

async function reopenExampleWorkspace() {
  const id = state.exampleWorkspaceId;
  try {
    const saved = await workspaces.restore(id, { fallback: false });
    if (!state.analysis?.isExample || state.exampleWorkspaceId !== id) return;
    if (saved) {
      activateWorkspace(saved);
      state.topic = loc(saved.analysis.subject.title);
      render();
      $("mainContent").focus();
      return;
    }
  } catch { /* Use the same message as startup restore. */ }
  showToast(t("workspaceRestoreError"), "crit");
}

function activateWorkspace(active, { phase = 2, tab = "case" } = {}) {
  activeWorkspace = active;
  state.exampleWorkspaceId = null;
  state.analysis = active.analysis;
  state.humanApproved = active.approved ? active.analysis : false;
  state.lens = active.analysis.analysis_lens;
  state.analysisLang = active.analysis.language;
  state.sourceAccess = active.sourceAccess;
  state.phase = phase;
  state.activeTab = tab;
  state.selectedLayer = "all";
  state.searchFilter = "";
  state.connFilter = "all";
  state.repairPatchText = "";
  if (active.workspace) {
    const id = active.workspace.workspace_id;
    PLATFORM.settings.update({ activeWorkspaceId: id });
    try { window.sessionStorage.setItem(TAB_WORKSPACE_KEY, id); } catch { /* Use the device setting on reload. */ }
  }
}

function activateSavedCase(active) {
  activateWorkspace(active);
  state.topic = loc(active.analysis.subject.title);
  state.context = "";
  state.suppliedSources = [];
  state.answerText = "";
  state.topicError = false;
  state.importBanner = null;
  savedAskInputs = askInputs();
}

function hasUnsavedCaseWork() {
  const typed = state.topic.trim() || state.answerText.trim() || state.context.trim() ||
    state.suppliedSources.some(({ title, url, excerpt }) => title.trim() || url.trim() || excerpt.trim());
  return Boolean((typed && askInputs() !== savedAskInputs) || (activeWorkspace && !activeWorkspace.workspace));
}

async function removeCaseSelection(id, nextId) {
  if (state.exampleWorkspaceId === id) {
    state.exampleWorkspaceId = null;
    render();
  }
  forgetWorkspaceId(id);
  if (activeWorkspace?.workspace?.workspace_id !== id) return;

  const keepDraft = state.phase === 1 || hasUnsavedCaseWork();
  activeWorkspace = null;
  state.analysis = null;
  state.humanApproved = false;
  if (keepDraft) {
    state.phase = 1;
    render();
    return;
  }
  state.answerText = "";
  state.importBanner = null;
  state.topic = "";
  state.context = "";
  state.suppliedSources = [];
  state.phase = 1;
  savedAskInputs = askInputs();
  render();
  if (nextId) {
    const next = await workspaces.restore(nextId, { fallback: false }).catch(() => null);
    if (next && !state.analysis && !state.importing && askInputs() === savedAskInputs) {
      activateSavedCase(next);
      render();
    }
  }
}

async function importAnalysis(data) {
  if (isWorkspaceBundle(data)) {
    // A bundle does not carry what is typed in Ask, so an edited draft stays unsaved.
    const [topic, context, , sources] = JSON.parse(savedAskInputs);
    const edited = JSON.stringify([state.topic, state.context, state.suppliedSources]) !==
      JSON.stringify([topic, context, sources]);
    const active = await workspaces.importBundle(data);
    activateWorkspace(active);
    if (!edited) savedAskInputs = askInputs();
    void savedCases.refresh();
    if (active.ignoredBackupReview) showToast(t("workspaceBackupReviewIgnored"), "warn");
    return;
  }
  if (data.artifact && (data.artifact !== WORKBENCH_ANALYSIS_ARTIFACT || data.artifact_version !== 1)) {
    throw new Error("Unsupported analysis artifact.");
  }
  const raw = data.artifact === WORKBENCH_ANALYSIS_ARTIFACT ? data.analysis : data;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error("Invalid analysis.");
  const payload = !raw.layers && raw.result && typeof raw.result === "object" && !Array.isArray(raw.result)
    ? raw.result : raw;
  const analysis = normalizeAnalysis(payload, {
    defaultLens: state.lens,
    defaultLang: state.analysisLang,
    defaultTopic: state.topic,
    sourceAccess: state.sourceAccess,
  });
  try {
    activateWorkspace(await workspaces.create(payload, analysis, state.sourceAccess, state.suppliedSources));
    savedAskInputs = askInputs();
    void savedCases.refresh();
  } catch (error) {
    if (error?.code === "STORAGE_OPEN_TIMEOUT") throw error;
    activateWorkspace({ analysis, approved: false, sourceAccess: state.sourceAccess });
    showToast(t("workspaceSaveError"), "crit");
  }
}

async function saveReview() {
  const active = activeWorkspace;
  if (!active?.workspace || active.analysis !== state.analysis) return true;
  try {
    const latest = await workspaces.saveReview(active, state.humanApproved === state.analysis);
    void savedCases.refresh();
    if (!latest) return true;
    if (activeWorkspace === active) {
      activateWorkspace(latest, { phase: state.phase, tab: state.activeTab });
      showToast(t("workspaceChangedInAnotherTab"), "warn");
    }
  } catch {
    showToast(t("workspaceSaveError"), "crit");
  }
  return false;
}

function renderMain() {
  const host = $("regionHost");
  if (!host) return;
  PLATFORM.performance.measure(`render.phase${state.phase}`, () => {
    if (state.phase === 1) {
      host.innerHTML = renderPhaseAsk(state, { t, tt, loc, casesLabel: savedCases.label(), caseCount: savedCases.count() });
      bindPhaseAskEvents(state, {
        $, t, tt, loc, render, loadExample, showToast, copyText, importAnalysis, persistSettings, openCases: savedCases.open,
      });
    } else if (state.phase === 2) {
      host.innerHTML = renderPhaseExplore(state, { t, tt, loc });
      bindPhaseExploreEvents(state, {
        $,
        render,
        renderMain,
        saveReview,
        clearWorkspaceSelection,
        reopenExampleWorkspace,
        openInspector: dialogs.openInspector,
        openRepair: dialogs.openRepair,
      });
    } else {
      const current = activeWorkspace?.workspace && activeWorkspace.analysis === state.analysis ? activeWorkspace : null;
      host.innerHTML = renderPhaseExport(state, { t, tt, loc, hasWorkspace: Boolean(current) });
      bindPhaseExportEvents(state, {
        $, t, loc, appVersion: metaVersion, render, showToast, saveReview,
        buildBundle: current ? () => workspaces.bundle(current) : null,
      });
    }
  });
}

function render() {
  PLATFORM.renderer.renderAll();
}

dialogs = createDialogsController(state, { $, t, tt, loc, render, showToast, copyText, saveReview, showExample });
const olderResearch = createOlderResearch({
  $, t, tt, showToast, workspaces, settings: PLATFORM.settings, loadValidator, openDialog: dialogs.openDialog,
});
const savedCases = createSavedCases({
  $, t, tt, loc, workspaces, openDialog: dialogs.openDialog,
  activeId: () => activeWorkspace?.workspace?.workspace_id,
  activateCase: (active) => {
    activateSavedCase(active);
    render();
  },
  hasUnsavedCaseWork, removeCaseSelection,
});

function setUiLanguage(lang) {
  state.uiLang = lang;
  persistSettings();
  render();
}

let restoreTimer;
try {
  let id = PLATFORM.bootSettings.activeWorkspaceId;
  try { id = window.sessionStorage.getItem(TAB_WORKSPACE_KEY) ?? id; } catch { /* Use the device setting. */ }
  const saved = id === "" ? null : await Promise.race([
    workspaces.restore(id, { fallback: !id }),
    new Promise((_, reject) => {
      restoreTimer = setTimeout(() => reject(new Error("Workspace restore timed out.")), WORKSPACE_RESTORE_TIMEOUT_MS);
    }),
  ]);
  if (saved) {
    activateSavedCase(saved);
  } else if (id) {
    forgetWorkspaceId(id);
    clearWorkspaceSelection();
    showToast(t("casesNoLongerSaved"), "warn");
  }
} catch {
  showToast(t("workspaceRestoreError"), "crit");
} finally {
  clearTimeout(restoreTimer);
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
  loadExample($("btnMenu"));
};
$("btnMenuCouncil").onclick = () => {
  $("displayMenu").hidden = true;
  $("btnMenu").setAttribute("aria-expanded", "false");
  dialogs.openCouncil($("btnMenu"));
};
$("btnMenuOlderResearch").onclick = () => {
  $("displayMenu").hidden = true;
  $("btnMenu").setAttribute("aria-expanded", "false");
  olderResearch.open();
};
$("btnMenuExportAll").onclick = () => {
  $("displayMenu").hidden = true;
  $("btnMenu").setAttribute("aria-expanded", "false");
  $("btnMenu").focus();
  olderResearch.exportAll();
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
  $("regionHost").removeAttribute("aria-busy");
  PLATFORM.renderer.renderAll();
  $("appShell").inert = false;
});
olderResearch.start();
void savedCases.refresh();

import { escapeHtml, safeFilenameStem } from "../core/mvp-export.js";
import { findLensPartner } from "../core/mvp-workspace.js";
import { WorkspaceStorageError } from "../core/workspace-storage.js";
import { downloadFile } from "./phase-export.js";

const lenses = [
  ["all", "casesAllLenses"], ["strategic", "lensStrategic"], ["biopolitical", "lensBio"],
];
const gates = [
  ["all", "casesAllGates"], ["approved", "casesApproved"], ["eligible", "casesEligible"],
  ["needs_check", "ev_unverified"], ["conceptual", "casesConceptual"],
];
const gateTones = { approved: "ok", eligible: "ok", needs_check: "warn", conceptual: "signal" };
const maxBundleBytes = 64 * 1024 * 1024;

export function createSavedCases({ $, t, tt, loc, workspaces, openDialog, activeId, activateCase, hasUnsavedCaseWork, removeCaseSelection, onRefresh }) {
  const dialog = $("casesDialog");
  const list = $("casesList");
  const search = $("inpCasesSearch");
  const fileInput = $("inpBundleFile");
  const importButton = $("btnImportCase");
  const lensFilters = $("casesLensFilters");
  const gateFilters = $("casesGateFilters");
  let entries = [];
  let unreadableCount = 0;
  let loaded = false;
  let refreshId = 0;
  let lens = "all";
  let gate = "all";
  let confirmation = null;
  let confirmOpenId = null;
  let busy = false;

  const language = () => dialog.ownerDocument.documentElement.lang;
  const count = () => loaded ? entries.length : null;
  const formatCount = (value) => new Intl.NumberFormat(language()).format(value);
  const label = () => loaded ? tt("casesCount", { count: formatCount(count()) }) : t("casesLabel");

  function renderChrome() {
    for (const button of [$("btnCases"), $("btnAskOpenLib")]) {
      if (!button) continue;
      button.textContent = label();
      if (loaded) button.dataset.caseCount = String(count());
    }
  }

  function feedback(kind, key) {
    const wrapper = $("casesFeedback");
    wrapper.dataset.state = kind;
    wrapper.dataset.message = key ?? "";
    wrapper.hidden = !kind;
    for (const [element, visible] of [[$("casesError"), kind === "error"], [$("casesSuccess"), kind === "success"]]) {
      element.hidden = !visible;
      element.textContent = visible ? t(key) : "";
    }
  }

  function renderFilters(container, options, selected, title) {
    container.setAttribute("aria-label", t(title));
    container.innerHTML = options.map(([value, key]) => `
      <button class="j-btn" data-size="sm" type="button" data-case-filter="${value}" aria-pressed="${selected === value}">${escapeHtml(t(key))}</button>
    `).join("");
  }

  function renderRows() {
    const focused = list.contains(dialog.ownerDocument.activeElement) ? dialog.ownerDocument.activeElement : null;
    const empty = $("casesEmpty");
    const unreadable = $("casesUnreadable");
    unreadable.hidden = unreadableCount === 0;
    unreadable.textContent = unreadableCount ? tt("casesUnreadable", {
      count: formatCount(unreadableCount), exportAll: t("exportAllBtn"),
    }) : "";
    const query = search.value.trim().toLocaleLowerCase(language());
    const visible = entries.filter((entry) => (lens === "all" || entry.lens === lens)
      && (gate === "all" || entry.gate.mode === gate)
      && `${entry.id} ${loc(entry.title)} ${loc(entry.context)}`.toLocaleLowerCase(language()).includes(query));
    const dateFormat = new Intl.DateTimeFormat(language(), { dateStyle: "medium" });
    const selected = activeId();
    list.innerHTML = visible.map((entry, index) => {
      const { id, title, context, lens, updatedAt, gate } = entry;
      const active = selected === id;
      const pendingDelete = confirmation?.id === id;
      const pendingOpen = confirmOpenId === id;
      const date = new Date(typeof updatedAt === "string" ? updatedAt : NaN);
      const questionId = `caseDeleteQuestion${index}`;
      const openQuestionId = `caseOpenQuestion${index}`;
      const action = (name, key, variant = "", description = "") => `<button class="j-btn" data-size="sm" type="button"
        data-case-action="${name}" ${variant ? `data-variant="${variant}"` : ""}
        aria-label="${escapeHtml(tt("casesActionLabel", { action: t(key), title: loc(title) }))}"
        ${description ? `aria-describedby="${description}"` : ""}>${escapeHtml(t(key))}</button>`;
      return `<li class="j-saved-case" data-case-id="${escapeHtml(id)}" data-lens="${lens}" data-gate="${gate.mode}" data-active="${active}">
        <div class="j-saved-case-head">
          <div class="j-chip-row">
            <span class="j-chip" data-tone="signal">${escapeHtml(t(lens === "strategic" ? "lensStrategic" : "lensBio"))}</span>
            <span class="j-status" data-tone="${gateTones[gate.mode]}"><span class="j-status-shape"></span>${escapeHtml(t(gates.find(([mode]) => mode === gate.mode)[1]))}</span>
            ${active ? `<span class="j-chip" data-tone="ok">${escapeHtml(t("casesActive"))}</span>` : ""}
          </div>
          ${Number.isFinite(date.getTime()) ? `<time datetime="${date.toISOString()}">${escapeHtml(dateFormat.format(date))}</time>` : ""}
        </div>
        <strong dir="auto">${escapeHtml(loc(title))}</strong>
        ${context ? `<p class="j-note-body" dir="auto">${escapeHtml(loc(context))}</p>` : ""}
        <p class="j-note-body">${escapeHtml(tt("evSummary", { v: gate.verified, t: gate.totalSrc }))}</p>
        ${pendingDelete ? `<p class="j-note-body" id="${questionId}" data-case-confirm>${escapeHtml(t("casesDeletePrompt"))}</p>` : ""}
        ${pendingOpen ? `<p class="j-note-body" id="${openQuestionId}" data-case-open-confirm>${escapeHtml(t("casesDiscardDraft"))}</p>` : ""}
        <div class="j-btn-row">
          ${pendingOpen ? action("discard-draft", "casesOpen", "primary", openQuestionId) +
            action("keep-draft", "casesCancel", "", openQuestionId) : action("open", "casesOpen", "primary")}
          ${action("export", "casesExport")}
          ${pendingDelete ? action("confirm", "casesConfirmDelete", "danger", questionId) + action("cancel", "casesCancel", "", questionId)
            : action("delete", "casesDelete", "ghost")}
        </div>
      </li>`;
    }).join("");
    empty.hidden = !loaded || visible.length > 0 || (entries.length === 0 && unreadableCount > 0);
    if (!empty.hidden) empty.textContent = t(entries.length ? "casesNoMatches" : "casesEmpty");
    if (focused) focusAction(focused.closest("[data-case-id]").dataset.caseId, focused.dataset.caseAction);
  }

  async function refresh() {
    const currentRefresh = ++refreshId;
    try {
      const latest = await workspaces.list();
      if (currentRefresh !== refreshId) return;
      entries = latest.entries;
      unreadableCount = latest.unreadableCount;
      loaded = true;
      renderChrome();
      if (dialog.open) renderRows();
      onRefresh();
    } catch {
      if (currentRefresh === refreshId && dialog.open) feedback("error", "casesLoadError");
    } finally {
      if (currentRefresh === refreshId) list.inert = false;
    }
  }

  function open(trigger) {
    if (dialog.open) return;
    confirmation = null;
    confirmOpenId = null;
    feedback("");
    $("casesDialogTitle").textContent = t("casesTitle");
    $("casesDialogIntro").textContent = t("casesIntro");
    $("btnCloseCases").setAttribute("aria-label", t("closeAria"));
    $("btnDoneCases").textContent = t("closeBtn");
    importButton.textContent = t("casesImport");
    $("casesSearchLabel").textContent = search.placeholder = t("casesSearch");
    renderFilters(lensFilters, lenses, lens, "casesLensFilter");
    renderFilters(gateFilters, gates, gate, "casesGateFilter");
    renderRows();
    openDialog(dialog, trigger);
    list.inert = true;
    void refresh();
  }

  function pickFilter(container, select) {
    container.onclick = (event) => {
      const button = event.target.closest("[data-case-filter]");
      if (!button) return;
      select(button.dataset.caseFilter);
      for (const filter of container.querySelectorAll("button")) {
        filter.setAttribute("aria-pressed", String(filter === button));
      }
      confirmation = null;
      confirmOpenId = null;
      renderRows();
    };
  }

  function focusAction(id, action) {
    const row = Array.from(list.children).find((element) => element.dataset.caseId === id);
    (row?.querySelector(`[data-case-action="${action}"]`) ?? search).focus();
  }

  list.onclick = async (event) => {
    const button = event.target.closest("[data-case-action]");
    if (!button || busy) return;
    const id = button.closest("[data-case-id]").dataset.caseId;
    const entry = entries.find((item) => item.id === id);
    const action = button.dataset.caseAction;
    if (!entry) return;
    feedback("");
    if (action === "delete" || action === "cancel") {
      confirmation = action === "delete" ? entry : null;
      confirmOpenId = null;
      renderRows();
      focusAction(id, confirmation ? "cancel" : "delete");
      return;
    }
    if (action === "keep-draft" || (action === "open" && hasUnsavedCaseWork())) {
      confirmation = null;
      confirmOpenId = action === "open" ? id : null;
      renderRows();
      focusAction(id, confirmOpenId ? "keep-draft" : "open");
      return;
    }

    busy = true;
    const opening = action === "open" || action === "discard-draft";
    try {
      if (opening) {
        const active = await workspaces.restore(id, { fallback: false });
        if (!active) throw new Error("Missing case");
        if (dialog.open) {
          dialog.addEventListener("close", () => {
            activateCase(active);
            $("mainContent").focus();
          }, { once: true });
          dialog.close();
        }
      } else if (action === "export") {
        const bundle = await workspaces.exportBundle(id);
        downloadFile(`${safeFilenameStem(id)}-bundle.json`, JSON.stringify(bundle, null, 2), "application/json");
        feedback("success", "casesExported");
      } else if (confirmation?.id === id) {
        await workspaces.remove(id, { expectedRevision: confirmation.revision });
        confirmation = null;
        await refresh();
        await removeCaseSelection(id, entries.find((item) => item.id !== id)?.id);
        if (dialog.open) {
          renderRows();
          search.focus();
        }
      }
    } catch (error) {
      if (action === "confirm") {
        confirmation = null;
        await refresh();
        if (dialog.open) focusAction(id, "delete");
      }
      const key = opening ? "workspaceRestoreError" : action === "export" ? "workspaceBackupError"
        : error.code === "WRITE_CONFLICT" ? "casesDeleteConflict" : "casesDeleteError";
      feedback("error", key);
    } finally {
      busy = false;
    }
  };

  fileInput.onchange = async () => {
    const [file] = fileInput.files;
    if (!file || busy) return;
    if (file.size > maxBundleBytes) {
      fileInput.value = "";
      feedback("error", "casesBundleTooLarge");
      return;
    }
    busy = true;
    importButton.setAttribute("aria-disabled", "true");
    confirmation = null;
    confirmOpenId = null;
    feedback("");
    try {
      await workspaces.importBundle(await file.text(), { requireNew: true });
      search.value = "";
      lens = gate = "all";
      renderFilters(lensFilters, lenses, lens, "casesLensFilter");
      renderFilters(gateFilters, gates, gate, "casesGateFilter");
      await refresh();
      feedback("success", "casesImported");
    } catch (error) {
      const key = error.code === "WORKSPACE_EXISTS" ? "casesDuplicate"
        : error.code === "WORKSPACE_VERSION_CONFLICT" ? "casesVersionConflict"
          : error instanceof WorkspaceStorageError ? "workspaceSaveError" : "casesBadBundle";
      feedback("error", key);
    } finally {
      fileInput.value = "";
      busy = false;
      importButton.removeAttribute("aria-disabled");
    }
  };

  pickFilter(lensFilters, (value) => { lens = value; });
  pickFilter(gateFilters, (value) => { gate = value; });
  search.oninput = () => {
    confirmation = null;
    confirmOpenId = null;
    renderRows();
  };
  $("btnCases").onclick = () => open($("btnCases"));
  $("btnCloseCases").onclick = $("btnDoneCases").onclick = () => dialog.close();
  importButton.onclick = () => { if (!busy) fileInput.click(); };

  return { count, label, open, refresh, renderChrome, partner: (entry) => findLensPartner(entries, entry) };
}

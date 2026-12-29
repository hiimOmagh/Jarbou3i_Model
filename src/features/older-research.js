import { escapeHtml, safeFilenameStem } from "../core/mvp-export.js";
import { downloadFile } from "./phase-export.js";

function downloadJson(filename, value) {
  downloadFile(filename, JSON.stringify(value, null, 2), "application/json");
}

export function createOlderResearch({ $, t, tt, showToast, workspaces, settings, loadValidator, openDialog }) {
  const menuButton = $("btnMenuOlderResearch");
  const trigger = $("btnMenu");
  const notice = $("olderResearchNotice");
  const dialog = $("olderResearchDialog");
  const list = $("olderResearchList");
  let noticeSeen = settings.read().olderResearchNoticeSeen === true;
  let backend;
  let dossierRepository;
  let entries = [];

  function renderChrome() {
    menuButton.textContent = t("olderResearchTitle");
    menuButton.hidden = entries.length === 0;
    notice.hidden = menuButton.hidden || noticeSeen;
    $("btnMenuExportAll").textContent = t("exportAllBtn");
    $("olderResearchTitle").textContent = t("olderResearchTitle");
    $("olderResearchIntro").textContent = t("olderResearchIntro");
    $("olderResearchNoticeText").textContent = t("olderResearchNotice");
    $("btnOlderResearchNoticeShow").textContent = t("olderResearchNoticeShow");
    $("btnOlderResearchNoticeDismiss").textContent = t("olderResearchNoticeDismiss");
    $("btnCloseOlderResearch").setAttribute("aria-label", t("closeAria"));
    $("btnDoneOlderResearch").textContent = t("closeBtn");
  }

  async function save(dossierId) {
    const filename = safeFilenameStem(dossierId);
    try {
      const { exportPairedBackup } = await import("../core/paired-backup.js");
      const { archive } = await exportPairedBackup({
        dossierId,
        dossierRepository,
        workspaceRepository: workspaces.repository,
        validatePayload: await loadValidator(),
      });
      downloadJson(`${filename}-backup.json`, archive);
      showToast(t("olderResearchSaved"));
    } catch {
      try {
        const record = await backend.get(dossierId);
        if (!record) throw new Error("Missing dossier");
        downloadJson(`${filename}.json`, record);
        showToast(t("olderResearchSavedAlone"), "warn");
      } catch {
        showToast(t("olderResearchFailed"), "crit");
      }
    }
  }

  function open() {
    if (!entries.length || dialog.open) return;
    const dateFormat = new Intl.DateTimeFormat(list.closest("[lang]")?.lang, { dateStyle: "medium" });
    list.innerHTML = entries.map((entry) => {
      const question = entry.framing?.question || t("olderResearchUntitled");
      const status = entry.integrity_status === "verified"
        ? tt("olderResearchUpdated", { date: dateFormat.format(new Date(entry.updated_at)) })
        : t("olderResearchDamaged");
      return `<li class="j-older-research-row">
        <div>
          <strong dir="auto">${escapeHtml(question)}</strong>
          <div class="j-older-research-date">${escapeHtml(status)}</div>
        </div>
        <button class="j-btn" data-size="sm" type="button">${escapeHtml(t("olderResearchSave"))}</button>
      </li>`;
    }).join("");
    list.querySelectorAll("button").forEach((button, index) => {
      button.onclick = async () => {
        button.disabled = true;
        try {
          await save(entries[index].dossier_id);
        } finally {
          button.disabled = false;
        }
      };
    });
    openDialog(dialog, trigger);
    if (!noticeSeen) dismissNotice();
  }

  async function exportAll() {
    try {
      const collection = await workspaces.exportAll();
      const saved = collection.workspaces.length;
      const kept = collection.unreadable_records.length;
      if (!saved && !kept) {
        showToast(t("exportAllEmpty"));
        return;
      }
      downloadJson("jarbou3i-workspaces.json", collection);
      if (kept) {
        showToast(tt("exportAllSavedWithUnreadable", { saved, kept }), "warn");
      } else {
        showToast(tt("exportAllSaved", { count: saved }));
      }
    } catch {
      showToast(t("exportAllFailed"), "crit");
    }
  }

  function dismissNotice() {
    noticeSeen = true;
    settings.update({ olderResearchNoticeSeen: true });
    notice.hidden = true;
  }

  $("btnOlderResearchNoticeShow").onclick = open;
  $("btnOlderResearchNoticeDismiss").onclick = () => {
    dismissNotice();
    trigger.focus();
  };
  $("btnCloseOlderResearch").onclick = () => dialog.close();
  $("btnDoneOlderResearch").onclick = () => dialog.close();

  async function start() {
    try {
      const { createDossierRepository, createIndexedDbDossierBackend, dossierDatabaseExists } =
        await import("../core/research-dossier.js");
      if (!(await dossierDatabaseExists())) return;
      backend = createIndexedDbDossierBackend();
      dossierRepository = createDossierRepository({ backend });
      entries = await dossierRepository.list();
      renderChrome();
    } catch {
      dossierRepository?.close();
    } finally {
      notice.dataset.olderResearchReady = "true";
    }
  }

  return { open, exportAll, renderChrome, start };
}

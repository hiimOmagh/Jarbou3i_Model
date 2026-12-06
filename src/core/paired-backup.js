/* Read-only full backup export, using the existing case archive and native member formats. */
import { sha256 } from "./canonical-json.js";
import { createCaseArchive } from "./case-archive.js";
import { verifyDossier } from "./research-dossier.js";
import { createWorkspaceBundle } from "./workspace-contract.js";

export class PairedBackupError extends Error {
  constructor(code, message, details = null) {
    super(message || code);
    this.name = "PairedBackupError";
    this.code = code;
    this.details = details;
  }
}

const compareIds = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

function summarize(dossier, workspaces, exportedAt = null) {
  const promotionsCount = (dossier?.excerpts || []).reduce(
    (sum, excerpt) => sum + (excerpt.promotions?.length || 0),
    0,
  );
  return {
    dossierId: dossier?.dossier_id || "",
    dossierRevision: dossier?.revision ?? 0,
    question: dossier?.framing?.question || "",
    workspacesCount: workspaces.length,
    workspaceTitles: workspaces.map((entry) => entry.metadata?.title || entry.workspace_id),
    linksCount: (dossier?.analyses || []).length,
    sourcesCount: (dossier?.sources || []).length,
    excerptsCount: (dossier?.excerpts || []).length,
    promotionsCount,
    ...(exportedAt ? { exportedAt } : {}),
  };
}

/** Collects deduplicated sorted workspace IDs linked by analyses or promotions. */
export function collectRequiredWorkspaceIds(dossier) {
  const ids = new Set();
  for (const link of dossier?.analyses || []) {
    if (typeof link?.workspace_id === "string" && link.workspace_id) ids.add(link.workspace_id);
  }
  for (const excerpt of dossier?.excerpts || []) {
    for (const pointer of excerpt?.promotions || []) {
      if (typeof pointer?.workspace_id === "string" && pointer.workspace_id) ids.add(pointer.workspace_id);
    }
  }
  return [...ids].sort(compareIds);
}

/** Checks that a dossier and all linked workspaces exist, verify, and form a complete archive. */
export async function preflightPairedExport({
  dossierId,
  dossierRepository,
  workspaceRepository,
  validatePayload,
  clock,
  cryptoImpl,
} = {}) {
  if (typeof validatePayload !== "function") {
    throw new PairedBackupError("ARCHIVE_VALIDATOR_REQUIRED", "Payload validator is required.");
  }
  if (typeof dossierId !== "string" || !dossierId) {
    return {
      ok: false,
      code: "PAIRED_BACKUP_CASE_MISSING",
      dossierId: "",
      requiredWorkspaceIds: [],
      missingWorkspaceIds: [],
      corruptWorkspaceIds: [],
    };
  }
  let dossier;
  try {
    const stored = await dossierRepository.get(dossierId);
    dossier = stored ? await verifyDossier(stored, { cryptoImpl }) : null;
  } catch (error) {
    return {
      ok: false,
      code: error?.code || "PAIRED_BACKUP_CASE_INVALID",
      dossierId,
      requiredWorkspaceIds: [],
      missingWorkspaceIds: [],
      corruptWorkspaceIds: [],
    };
  }
  if (!dossier) {
    return {
      ok: false,
      code: "PAIRED_BACKUP_CASE_MISSING",
      dossierId,
      requiredWorkspaceIds: [],
      missingWorkspaceIds: [],
      corruptWorkspaceIds: [],
    };
  }

  const requiredWorkspaceIds = collectRequiredWorkspaceIds(dossier);
  const missingWorkspaceIds = [];
  const corruptWorkspaceIds = [];
  const workspaces = [];
  const bundles = [];

  for (const id of requiredWorkspaceIds) {
    try {
      const workspace = await workspaceRepository.get(id);
      if (!workspace) {
        missingWorkspaceIds.push(id);
        continue;
      }
      const bundle = await createWorkspaceBundle(workspace, { clock, cryptoImpl });
      for (const payload of [...workspace.revisions.map((revision) => revision.canonical_payload), workspace.working_draft.canonical_payload]) {
        const result = await validatePayload(structuredClone(payload), structuredClone(workspace.analysis_identity));
        if (result?.valid !== true) throw new PairedBackupError("ARCHIVE_ANALYSIS_INVALID");
      }
      workspaces.push(workspace);
      bundles.push(bundle);
    } catch {
      corruptWorkspaceIds.push(id);
    }
  }

  if (missingWorkspaceIds.length > 0 || corruptWorkspaceIds.length > 0) { // guard: completeness
    const code = missingWorkspaceIds.length > 0 ? "PAIRED_BACKUP_INCOMPLETE" : "PAIRED_BACKUP_CORRUPT_MEMBER";
    return {
      ok: false,
      code,
      dossier,
      requiredWorkspaceIds,
      missingWorkspaceIds,
      corruptWorkspaceIds,
      summary: summarize(dossier, workspaces),
    };
  }

  try {
    const archive = await createCaseArchive({ dossier, workspaces: bundles }, { clock, cryptoImpl, validatePayload });
    return {
      ok: true,
      code: "READY",
      dossier,
      workspaces,
      bundles,
      archive,
      requiredWorkspaceIds,
      missingWorkspaceIds: [],
      corruptWorkspaceIds: [],
      summary: summarize(dossier, workspaces, archive.exported_at),
    };
  } catch (error) {
    if (error?.code === "ARCHIVE_VALIDATOR_REQUIRED") throw error;
    return {
      ok: false,
      code: error?.code || "PAIRED_BACKUP_INVALID",
      dossier,
      requiredWorkspaceIds,
      missingWorkspaceIds: [],
      corruptWorkspaceIds: [],
      summary: summarize(dossier, workspaces),
    };
  }
}

/** Exports a complete paired archive after preflight and a consistency reread. */
export async function exportPairedBackup({
  dossierId,
  dossierRepository,
  workspaceRepository,
  validatePayload,
  clock,
  cryptoImpl,
} = {}) {
  const preflight = await preflightPairedExport({
    dossierId,
    dossierRepository,
    workspaceRepository,
    validatePayload,
    clock,
    cryptoImpl,
  });
  if (!preflight.ok) {
    throw new PairedBackupError(preflight.code, preflight.code, preflight);
  }
  const { archive, dossier, workspaces, bundles, summary } = preflight;

  // Reread both stores after building the archive to detect concurrent edits or deletions.
  let rereadChanged = false;
  try {
    const latestDossier = await dossierRepository.get(dossier.dossier_id);
    if (
      !latestDossier ||
      latestDossier.revision !== dossier.revision ||
      (await sha256(latestDossier, cryptoImpl)) !== archive.manifest.dossier.sha256
    ) {
      rereadChanged = true;
    } else {
      for (let i = 0; i < workspaces.length; i += 1) {
        const current = await workspaceRepository.get(workspaces[i].workspace_id);
        if (
          !current ||
          current.repository_revision !== workspaces[i].repository_revision ||
          (await sha256(current, cryptoImpl)) !== bundles[i].checksum.workspace
        ) {
          rereadChanged = true;
          break;
        }
      }
      // A linked-answer reread may itself overlap a case edit in another tab.
      const finalDossier = await dossierRepository.get(dossier.dossier_id);
      if (!finalDossier || (await sha256(finalDossier, cryptoImpl)) !== archive.manifest.dossier.sha256) {
        rereadChanged = true; // guard: final-case-reread
      }
    }
  } catch {
    rereadChanged = true;
  }

  if (rereadChanged) { // guard: reread-concurrency
    throw new PairedBackupError(
      "PAIRED_BACKUP_CHANGED_DURING_EXPORT",
      "Case or linked workspace changed during export.",
      { dossierId: dossier.dossier_id },
    );
  }

  return { archive, manifest: archive.manifest, summary };
}


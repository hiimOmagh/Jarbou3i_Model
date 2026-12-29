/* Bridge between the v11 review view and the versioned workspace repository. */

import { createIndexedDbWorkspaceBackend, createWorkspaceRepository, WorkspaceStorageError } from "./workspace-storage.js";
import {
  canonicalStringify, compareWorkspaceDates, createWorkspace, createWorkspaceBundle, migrateWorkspace, parseWorkspaceBundle, WORKSPACE_BUNDLE_FORMAT,
} from "./workspace-contract.js";
import { canonicalAnalysis, normalizeAnalysis, WORKBENCH_ANALYSIS_ARTIFACT } from "./mvp-parser.js";
import { projectReviewLedger } from "./review-ledger.js";
import { computeGate, missingSourceIds, sourceUrl } from "./mvp-gate.js";

const reviewStatuses = ["unverified", "verified", "waived", "disputed"];
const sourceModes = ["none", "provided", "web"];

export const isWorkspaceBundle = (value) => value.artifact === WORKSPACE_BUNDLE_FORMAT;
export const WORKSPACE_COLLECTION_FORMAT = "jarbou3i-workspace-collection";

export function findLensPartner(entries, { id, pairId, lens }) {
  if (!pairId) return null;
  const opposite = lens === "strategic" ? "biopolitical" : "strategic";
  return entries.find((entry) => entry.id !== id && entry.pairId === pairId && entry.lens === opposite) ?? null;
}

function legacyVerification(workspace, payload) {
  const history = new Map(workspace.revisions.map((revision) => [revision.revision_id, revision.canonical_payload]));
  const byId = (analysis) => {
    const items = analysis?.evidence?.items;
    return new Map((Array.isArray(items) ? items : []).map((item) => [item?.id, item]));
  };
  const verifiedSource = (item) => item?.verification_status === "verified" && item.verified_by && item.verification_date &&
    sourceUrl(item.source_url) ? JSON.stringify([sourceUrl(item.source_url), item.verified_by, item.verification_date]) : "";
  const current = byId(payload);
  const verified = new Set();
  for (const record of workspace.resolution_ledger.records) {
    if (record.transaction?.type === "revision_restore") continue;
    const before = byId(history.get(record.base_revision_id));
    const after = byId(history.get(record.committed_revision_id));
    for (const [id, item] of after) {
      const source = verifiedSource(item);
      if (source && source !== verifiedSource(before.get(id)) && source === verifiedSource(current.get(id))) verified.add(id);
    }
  }
  return verified;
}

function openWorkspace(workspace) {
  const { canonical_payload: payload, payload_checksum: checksum } = workspace.working_draft;
  const storedReview = workspace.metadata.workbench_review;
  const review = storedReview?.draft_checksum === checksum ? storedReview : null;
  const access = workspace.metadata.answer_boundary?.access;
  const analysis = normalizeAnalysis(payload, {
    defaultLens: workspace.analysis_identity.lens_id,
    defaultLang: workspace.analysis_identity.language,
    defaultTopic: workspace.metadata.title,
    sourceAccess: sourceModes.includes(review?.source_access) ? review.source_access : access || "web",
  });
  analysis.analysis_id = workspace.analysis_identity.analysis_id || workspace.workspace_id;

  const legacyNotes = projectReviewLedger(workspace.review_ledger, { currentDraftChecksum: checksum });
  for (const task of legacyNotes.tasks.values()) {
    task.notes.forEach((note, index) => analysis.notes.push({
      id: `legacy-${task.task_key}-${index}`,
      title: note.reviewer.display_name,
      detail: note.note,
      disposition: task.status === "completed" || task.status === "waived" ? "resolved" : "open",
    }));
  }
  const evidence = new Map((Array.isArray(review?.evidence) ? review.evidence : []).map((item) => [item?.id, item]));
  const verified = review ? new Set() : legacyVerification(workspace, payload);
  for (const item of analysis.evidence) {
    const saved = evidence.get(item.id);
    if (!saved) {
      if (verified.has(item.id)) item.status = "verified";
      continue;
    }
    item.url = sourceUrl(saved.url);
    item.proposedUrl = sourceUrl(saved.proposedUrl);
    if (typeof saved.date === "string") item.date = saved.date;
    if (typeof saved.quote === "string") item.quote = saved.quote;
    if (reviewStatuses.includes(saved.status) && (saved.status !== "verified" || item.url)) {
      item.status = saved.status;
    }
  }
  const notes = new Map((Array.isArray(review?.notes) ? review.notes : []).map((item) => [item?.id, item?.disposition]));
  for (const note of analysis.notes) {
    const disposition = notes.get(note.id);
    if (disposition === "resolved" || disposition === "open") note.disposition = disposition;
  }
  const unsourced = new Set(Array.isArray(review?.unsourced_refs) ? review.unsourced_refs : []);
  analysis.unsourcedRefs = missingSourceIds(analysis).filter((id) => unsourced.has(id));
  // An approval saved by an earlier version does not outlive a check added since.
  const approved = review?.approved === true && computeGate(analysis, analysis).mode === "approved";
  return session(workspace, analysis, approved,
    sourceModes.includes(review?.source_access) ? review.source_access : access || "web");
}

function session(workspace, analysis, approved, sourceAccess) {
  return { workspace, analysis, approved, sourceAccess, pending: Promise.resolve() };
}

function reviewSnapshot(active, approved) {
  return {
    draft_checksum: active.workspace.working_draft.payload_checksum,
    source_access: active.sourceAccess,
    approved,
    evidence: active.analysis.evidence.map(({ id, status, url, proposedUrl, date, quote }) =>
      ({ id, status, url, proposedUrl, date, ...(typeof quote === "string" ? { quote } : {}) })),
    notes: active.analysis.notes.map(({ id, disposition }) => ({ id, disposition })),
    ...(active.analysis.unsourcedRefs?.length ? { unsourced_refs: active.analysis.unsourcedRefs } : {}),
  };
}

function workspaceContent({ repository_revision, metadata, ...workspace }) {
  const { workbench_review, updated_at, ...contentMetadata } = metadata;
  return canonicalStringify({ ...workspace, metadata: contentMetadata });
}

// The bundle checksum establishes integrity. Review must happen on this device.
function resetVerification(active) {
  const resetStatuses = active.analysis.evidence.filter(({ status }) => status === "verified" || status === "waived");
  if (!active.approved && !resetStatuses.length && !active.analysis.unsourcedRefs.length) return false;
  active.approved = false;
  for (const item of resetStatuses) item.status = "unverified";
  active.analysis.unsourcedRefs = [];
  return true;
}

// Review work that would survive an import: what is left once verification is reset.
function importedReview(workspace) {
  const active = openWorkspace(workspace);
  resetVerification(active);
  return canonicalStringify(reviewSnapshot(active, false));
}

function duplicateBundleError(local, incoming, requireNew) {
  if (workspaceContent(local) !== workspaceContent(incoming) ||
      (requireNew && importedReview(local) !== importedReview(incoming))) {
    return new WorkspaceStorageError(requireNew ? "WORKSPACE_VERSION_CONFLICT" : "WORKSPACE_EXISTS",
      "A different version of this workspace is already saved on this device.");
  }
  if (requireNew) return new WorkspaceStorageError("WORKSPACE_EXISTS", "This workspace is already saved on this device.");
  return null;
}

export function createWorkbenchWorkspaces({
  repository = createWorkspaceRepository({ backend: createIndexedDbWorkspaceBackend() }),
} = {}) {
  function replaceReview(workspace, review) {
    const expectedRevision = workspace.repository_revision;
    return repository.replace({
      ...workspace,
      repository_revision: expectedRevision + 1,
      metadata: { ...workspace.metadata, workbench_review: review, updated_at: new Date().toISOString() },
    }, { expectedRevision });
  }

  return {
    repository,
    async list() {
      const entries = await Promise.all((await repository.listRecords()).map(async (record) => {
        try {
          const workspace = await migrateWorkspace(record);
          if (workspace.metadata.archived_at) return null;
          const { analysis, approved } = openWorkspace(workspace);
          return {
            id: workspace.workspace_id,
            revision: workspace.repository_revision,
            pairId: workspace.metadata.pairId,
            title: analysis.subject.title,
            context: analysis.subject.whoWantsWhat || analysis.subject.question,
            lens: analysis.analysis_lens,
            updatedAt: workspace.metadata.updated_at,
            gate: computeGate(analysis, approved && analysis),
            additions: [
              analysis.subject.thesis,
              analysis.subject.whatChangesIt,
              ...analysis.layers.flatMap(({ records }) => records.map(({ detail }) => detail).filter(Boolean).slice(0, 3)),
            ],
          };
        } catch {
          return false;
        }
      }));
      return {
        entries: entries.filter(Boolean).sort((a, b) => compareWorkspaceDates(b.updatedAt, a.updatedAt)),
        unreadableCount: entries.filter((entry) => entry === false).length,
      };
    },
    async remove(id, { expectedRevision } = {}) {
      if (!Number.isInteger(expectedRevision) || expectedRevision < 1) {
        throw new WorkspaceStorageError("EXPECTED_REVISION_REQUIRED", "Safe removal requires the previously read revision.");
      }
      return repository.remove(id, { expectedRevision });
    },
    async exportBundle(id) {
      const workspace = await repository.get(id);
      if (!workspace) throw new WorkspaceStorageError("WORKSPACE_NOT_FOUND", "This workspace is no longer saved.");
      return createWorkspaceBundle(workspace);
    },
    // Read-only: every saved workspace in one file. Records that no longer
    // check out are kept as stored, so the file loses nothing.
    async exportAll({ clock = () => new Date().toISOString() } = {}) {
      const records = await repository.listRecords();
      const workspaces = [];
      const unreadable_records = [];
      for (const record of records) {
        try {
          workspaces.push(await createWorkspaceBundle(await migrateWorkspace(record), { clock }));
        } catch {
          unreadable_records.push(record);
        }
      }
      return {
        artifact: WORKSPACE_COLLECTION_FORMAT,
        artifact_version: 1,
        exported_at: clock(),
        workspaces,
        unreadable_records,
      };
    },
    async restore(id, { fallback = true } = {}) {
      const selected = id ? await repository.get(id) : null;
      if (selected) return openWorkspace(selected);
      if (!fallback) return null;
      const entries = await repository.list();
      const last = entries.find((entry) => entry.integrity_status === "verified");
      const recent = last ? await repository.get(last.workspace_id) : null;
      return recent ? openWorkspace(recent) : null;
    },
    async create(raw, analysis, sourceAccess, suppliedSources, { pairId, pairedFrom } = {}) {
      const { analysis_id, analysis_lens, language } = analysis;
      const payload = canonicalAnalysis(analysis) || {
        ...raw, analysis_id, analysis_lens, language,
        analysis_contract: WORKBENCH_ANALYSIS_ARTIFACT, schema_version: "1",
      };
      let origin;
      if (pairedFrom) {
        origin = await repository.get(pairedFrom);
        const lens = origin?.analysis_identity.lens_id;
        const existing = origin?.metadata.pairId && (await repository.list()).some((entry) =>
          entry.workspace_id !== pairedFrom && entry.metadata?.pairId === origin.metadata.pairId &&
          entry.analysis_identity.lens_id === analysis_lens);
        if (!origin || origin.metadata.archived_at || lens === analysis_lens ||
            existing) {
          throw new WorkspaceStorageError("PAIR_UNAVAILABLE", "The source case is unavailable for pairing.");
        }
      }
      const workspace = await createWorkspace({
        analysis: payload,
        pairId,
        title: (typeof analysis.subject.title === "string" ? analysis.subject.title
          : analysis.subject.title[analysis.language] || analysis.subject.title.en) || "Analysis",
        manifest: {
          id: analysis.analysis_lens,
          contractId: analysis.analysis_contract,
          schemaVersion: analysis.schema_version,
          language,
        },
        answerBoundary: {
          access: sourceAccess,
          sources: sourceAccess === "provided" ? suppliedSources.map(({ title }) => title.trim()).filter(Boolean) : [],
        },
      });
      let replacement;
      if (origin) {
        // A new pairing gets its own ID so importing an older, deleted partner can't displace it.
        const newPairId = `pair_${workspace.workspace_id}`;
        workspace.metadata.pairId = newPairId;
        replacement = {
          expectedRevision: origin.repository_revision,
          workspace: {
            ...origin,
            repository_revision: origin.repository_revision + 1,
            metadata: { ...origin.metadata, pairId: newPairId, updated_at: workspace.metadata.updated_at },
          },
        };
      }
      return session(await repository.create(workspace, { replacement }), analysis, false, sourceAccess);
    },
    async importBundle(bundle, { requireNew = false } = {}) {
      const workspace = await parseWorkspaceBundle(bundle);
      const local = await repository.get(workspace.workspace_id);
      if (local) {
        const conflict = duplicateBundleError(local, workspace, requireNew);
        if (conflict) throw conflict;
        return {
          ...openWorkspace(local),
          ignoredBackupReview: canonicalStringify(local.metadata.workbench_review ?? null) !==
            canonicalStringify(workspace.metadata.workbench_review ?? null),
        };
      }

      const active = openWorkspace(workspace);

      if (resetVerification(active)) {
        active.workspace = {
          ...workspace,
          metadata: { ...workspace.metadata, workbench_review: reviewSnapshot(active, false) },
        };
      }

      try {
        active.workspace = await repository.create(active.workspace);
      } catch (error) {
        if (!requireNew || error.code !== "WORKSPACE_EXISTS") throw error;
        const saved = await repository.get(workspace.workspace_id);
        throw saved ? duplicateBundleError(saved, workspace, true) : error;
      }
      return active;
    },
    async bundle(active) {
      await active.pending;
      return createWorkspaceBundle(active.workspace);
    },
    saveReview(active, approved) {
      const snapshot = reviewSnapshot(active, approved);
      const write = active.pending.then(async (latest) => {
        // All queued changes from the stale session share the same conflict result.
        if (latest) return latest;
        try {
          active.workspace = await replaceReview(active.workspace, snapshot);
        } catch (error) {
          if (error.code !== "WRITE_CONFLICT") throw error;
          const current = await repository.get(active.workspace.workspace_id);
          if (!current) throw error;
          return openWorkspace(current);
        }
      });
      active.pending = write.catch(() => {});
      return write;
    },
  };
}

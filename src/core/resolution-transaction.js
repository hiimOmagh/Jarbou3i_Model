/* Commit-grade resolution transactions for immutable canonical revisions. */

import { sha256, WorkspaceContractError } from "./canonical-json.js";
import {
  CANONICAL_DIFF_FORMAT,
  CANONICAL_DIFF_VERSION,
  canonicalDiff,
  createResolutionLedger,
  RESOLUTION_LEDGER_FORMAT,
  RESOLUTION_LEDGER_VERSION,
  reviewerSnapshot,
  validateRestoreTransaction,
  verifyResolutionLedger,
} from "./resolution-ledger.js";
import { verifyWorkspace } from "./workspace-contract.js";

export {
  CANONICAL_DIFF_FORMAT,
  CANONICAL_DIFF_VERSION,
  canonicalDiff,
  createResolutionLedger,
  RESOLUTION_LEDGER_FORMAT,
  RESOLUTION_LEDGER_VERSION,
  verifyResolutionLedger,
};

export const RESOLUTION_PROPOSAL_FORMAT = "jarbou3i-resolution-proposal";
export const RESOLUTION_PROPOSAL_VERSION = 1;

const clone = (value) => structuredClone(value);
const clean = (value) => String(value ?? "").trim();
const validDate = (value) => Number.isFinite(Date.parse(value));

function fail(code, message, details = {}) {
  throw new WorkspaceContractError(code, message, details);
}

function idFactoryDefault(prefix) {
  const id = globalThis.crypto?.randomUUID?.();
  if (!id) fail("ID_GENERATOR_UNAVAILABLE", "Secure resolution identifiers are unavailable.");
  return `${prefix}_${id}`;
}

function timestamp(clock) {
  const value = typeof clock === "function" ? clock() : new Date().toISOString();
  if (!validDate(value)) fail("INVALID_RESOLUTION_TIMESTAMP", "Resolution timestamps must be ISO-8601 values.");
  return value;
}

function normalizeValidation(result) {
  return {
    valid: Boolean(result?.valid),
    error_count: Array.isArray(result?.errors) ? result.errors.length : 0,
    warning_count: Array.isArray(result?.warnings) ? result.warnings.length : 0,
    errors: (result?.errors || []).map((issue) => ({
      path: clean(issue?.path || "/"),
      code: clean(issue?.code || "VALIDATION_ERROR"),
      message: clean(issue?.message),
    })),
  };
}

export async function createResolutionProposal(workspace, {
  validate,
  deriveDiagnostics = () => ({}),
  transaction = null,
  clock,
  idFactory = idFactoryDefault,
  cryptoImpl,
} = {}) {
  if (typeof validate !== "function") fail("RESOLUTION_VALIDATOR_REQUIRED", "A whole-document validator is required.");
  const verified = await verifyWorkspace(workspace, { cryptoImpl });
  const head = verified.revisions.find((revision) => revision.revision_id === verified.head_revision_id);
  const diff = canonicalDiff(head.canonical_payload, verified.working_draft.canonical_payload);
  if (!diff.change_count) fail("NO_RESOLUTION_CHANGES", "The working draft contains no changes to commit.");
  const validation = normalizeValidation(validate(clone(verified.working_draft.canonical_payload)));
  const proposalBody = {
    format: RESOLUTION_PROPOSAL_FORMAT,
    format_version: RESOLUTION_PROPOSAL_VERSION,
    proposal_id: idFactory("proposal"),
    created_at: timestamp(clock),
    workspace_id: verified.workspace_id,
    repository_revision: verified.repository_revision,
    base_revision_id: verified.head_revision_id,
    base_payload_checksum: head.payload_checksum,
    draft_id: verified.working_draft.draft_id,
    draft_checksum: verified.working_draft.payload_checksum,
    diff,
    validation,
    diagnostics_before: clone(deriveDiagnostics(clone(head.canonical_payload))),
    diagnostics_after: clone(deriveDiagnostics(clone(verified.working_draft.canonical_payload))),
    canonical_transport: false,
    approval_required: true,
    ...(transaction ? { transaction: clone(transaction) } : {}),
  };
  return Object.freeze({ ...proposalBody, proposal_checksum: await sha256(proposalBody, cryptoImpl) });
}

function validateProposal(proposal) {
  if (!proposal || proposal.format !== RESOLUTION_PROPOSAL_FORMAT || proposal.format_version !== RESOLUTION_PROPOSAL_VERSION) {
    fail("INVALID_RESOLUTION_PROPOSAL", "Resolution proposal format is unsupported.");
  }
  if (!proposal.approval_required || proposal.canonical_transport !== false || !proposal.diff?.change_count) {
    fail("INVALID_RESOLUTION_PROPOSAL", "Resolution proposal boundaries are malformed.");
  }
  if (proposal.transaction !== undefined) {
    validateRestoreTransaction(proposal.transaction, "INVALID_RESOLUTION_PROPOSAL");
  }
}

export async function commitResolution(workspace, proposal, {
  validate,
  deriveDiagnostics = () => ({}),
  reviewer,
  rationale,
  approved = false,
  clock,
  idFactory = idFactoryDefault,
  cryptoImpl,
} = {}) {
  if (!approved) fail("RESOLUTION_APPROVAL_REQUIRED", "Explicit approval is required before committing a resolution.");
  if (typeof validate !== "function") fail("RESOLUTION_VALIDATOR_REQUIRED", "A whole-document validator is required.");
  const next = await verifyWorkspace(workspace, { cryptoImpl });
  validateProposal(proposal);
  const { proposal_checksum: ignoredProposalChecksum, ...proposalBody } = proposal;
  const expectedProposalChecksum = await sha256(proposalBody, cryptoImpl);
  if (expectedProposalChecksum !== proposal.proposal_checksum) fail("RESOLUTION_PROPOSAL_TAMPERED", "Resolution proposal integrity check failed.");
  if (proposal.workspace_id !== next.workspace_id || proposal.repository_revision !== next.repository_revision
      || proposal.base_revision_id !== next.head_revision_id || proposal.draft_id !== next.working_draft.draft_id
      || proposal.draft_checksum !== next.working_draft.payload_checksum) {
    fail("STALE_RESOLUTION_PROPOSAL", "The workspace changed after this proposal was generated.");
  }
  const validation = normalizeValidation(validate(clone(next.working_draft.canonical_payload)));
  if (!validation.valid || validation.error_count) fail("RESOLUTION_VALIDATION_FAILED", "The full working draft must validate before commit.", { errors: validation.errors });
  const head = next.revisions.find((revision) => revision.revision_id === next.head_revision_id);
  const diff = canonicalDiff(head.canonical_payload, next.working_draft.canonical_payload);
  if (!diff.change_count) fail("NO_RESOLUTION_CHANGES", "The working draft contains no changes to commit.");
  if (await sha256(diff, cryptoImpl) !== await sha256(proposal.diff, cryptoImpl)) fail("STALE_RESOLUTION_DIFF", "The proposed diff no longer matches the working draft.");
  if (await sha256(validation, cryptoImpl) !== await sha256(proposal.validation, cryptoImpl)) fail("STALE_RESOLUTION_VALIDATION", "Validation changed after the proposal was generated.");
  const diagnosticsBefore = clone(deriveDiagnostics(clone(head.canonical_payload)));
  const diagnosticsAfter = clone(deriveDiagnostics(clone(next.working_draft.canonical_payload)));
  if (await sha256(diagnosticsBefore, cryptoImpl) !== await sha256(proposal.diagnostics_before, cryptoImpl)
      || await sha256(diagnosticsAfter, cryptoImpl) !== await sha256(proposal.diagnostics_after, cryptoImpl)) {
    fail("STALE_RESOLUTION_DIAGNOSTICS", "Diagnostics changed after the proposal was generated.");
  }
  const occurredAt = timestamp(clock);
  const reviewerRecord = reviewerSnapshot(reviewer);
  const rationaleText = clean(rationale);
  if (!rationaleText) fail("RESOLUTION_RATIONALE_REQUIRED", "A resolution commit requires a rationale.");
  const revisionId = idFactory("rev");
  const recordId = idFactory("resolution");
  const payload = clone(next.working_draft.canonical_payload);
  const payloadChecksum = await sha256(payload, cryptoImpl);
  let transaction = null;
  if (proposal.transaction?.type === "revision_restore") {
    const source = next.revisions.find((revision) => revision.revision_id === proposal.transaction.source_revision_id);
    if (!source
        || source.revision_id === head.revision_id
        || source.payload_checksum !== proposal.transaction.source_payload_checksum
        || source.kind !== proposal.transaction.source_revision_kind
        || payloadChecksum !== source.payload_checksum) {
      fail("STALE_RESTORE_SOURCE", "The selected restore source no longer matches this workspace.");
    }
    transaction = clone(proposal.transaction);
  }
  const recordBodyValue = {
    record_id: recordId,
    sequence: next.resolution_ledger.records.length + 1,
    occurred_at: occurredAt,
    previous_record_hash: next.resolution_ledger.head_record_hash,
    workspace_id: next.workspace_id,
    repository_revision_before: next.repository_revision,
    proposal_id: proposal.proposal_id,
    proposal_checksum: proposal.proposal_checksum,
    base_revision_id: head.revision_id,
    committed_revision_id: revisionId,
    committed_payload_checksum: payloadChecksum,
    source_draft_id: next.working_draft.draft_id,
    source_draft_checksum: next.working_draft.payload_checksum,
    diff_format: CANONICAL_DIFF_FORMAT,
    diff_version: CANONICAL_DIFF_VERSION,
    change_count: diff.change_count,
    diff_checksum: await sha256(diff, cryptoImpl),
    reviewer: reviewerRecord,
    rationale: rationaleText,
    validation,
    diagnostics_before: diagnosticsBefore,
    diagnostics_after: diagnosticsAfter,
    identity_assurance: "local_assertion",
    approval_mode: "explicit_local_confirmation",
    ...(transaction ? { transaction } : {}),
  };
  const record = { ...recordBodyValue, record_hash: await sha256(recordBodyValue, cryptoImpl) };
  next.revisions.push({
    revision_id: revisionId,
    parent_revision_id: head.revision_id,
    kind: transaction ? "restored_revision" : "committed_resolution",
    created_at: occurredAt,
    payload_checksum: payloadChecksum,
    canonical_payload: payload,
    resolution_record_id: recordId,
    ...(transaction ? { restored_from_revision_id: transaction.source_revision_id } : {}),
  });
  next.resolution_ledger.records.push(record);
  next.resolution_ledger.head_record_hash = record.record_hash;
  next.head_revision_id = revisionId;
  next.working_draft = {
    draft_id: idFactory("draft"),
    base_revision_id: revisionId,
    updated_at: occurredAt,
    payload_checksum: payloadChecksum,
    canonical_payload: clone(payload),
    dirty: false,
  };
  next.audit_events.push({
    event_id: idFactory("evt"),
    type: transaction ? "revision_restored" : "resolution_committed",
    occurred_at: occurredAt,
    revision_id: revisionId,
    ...(transaction ? { source_revision_id: transaction.source_revision_id } : {}),
  });
  next.repository_revision += 1;
  next.metadata.updated_at = occurredAt;
  await verifyResolutionLedger(next.resolution_ledger, { workspace: next, cryptoImpl });
  return next;
}

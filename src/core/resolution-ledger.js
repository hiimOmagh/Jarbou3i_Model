/* Append-only canonical resolution ledger and structural diff primitives. */

import { canonicalStringify, sha256, WorkspaceContractError } from "./canonical-json.js";

export const RESOLUTION_LEDGER_FORMAT = "jarbou3i-resolution-ledger";
export const RESOLUTION_LEDGER_VERSION = 1;
export const CANONICAL_DIFF_FORMAT = "jarbou3i-canonical-diff";
export const CANONICAL_DIFF_VERSION = 1;

const clone = (value) => structuredClone(value);
const clean = (value) => String(value ?? "").trim();
const isRecord = (value) => Boolean(value) && typeof value === "object" && !Array.isArray(value);
const validDate = (value) => Number.isFinite(Date.parse(value));

function fail(code, message, details = {}) {
  throw new WorkspaceContractError(code, message, details);
}

function pointerToken(value) {
  return String(value).replaceAll("~", "~0").replaceAll("/", "~1");
}

function timestamp(clock) {
  const value = typeof clock === "function" ? clock() : new Date().toISOString();
  if (!validDate(value)) fail("INVALID_RESOLUTION_TIMESTAMP", "Resolution timestamps must be ISO-8601 values.");
  return value;
}

export function reviewerSnapshot(reviewer) {
  const reviewerId = clean(reviewer?.reviewer_id);
  const displayName = clean(reviewer?.display_name);
  if (!reviewerId || !displayName) {
    fail("RESOLUTION_REVIEWER_REQUIRED", "A stable local reviewer ID and display name are required.");
  }
  return { reviewer_id: reviewerId, display_name: displayName, identity_assurance: "local_assertion" };
}

export function validateRestoreTransaction(transaction, code = "INVALID_RESTORE_PROVENANCE") {
  if (transaction?.type !== "revision_restore"
      || !clean(transaction?.source_revision_id)
      || !/^[a-f0-9]{64}$/.test(transaction?.source_payload_checksum || "")
      || !clean(transaction?.source_revision_kind)) {
    fail(code, "Revision-restore provenance is malformed.");
  }
}

function diffValues(before, after, path, changes) {
  if (canonicalStringify(before) === canonicalStringify(after)) return;
  if (Array.isArray(before) || Array.isArray(after)) {
    changes.push({
      operation: before === undefined ? "add" : after === undefined ? "remove" : "replace",
      path: path || "/",
      before: clone(before),
      after: clone(after),
    });
    return;
  }
  if (isRecord(before) && isRecord(after)) {
    const keys = [...new Set([...Object.keys(before), ...Object.keys(after)])].sort();
    for (const key of keys) diffValues(before[key], after[key], `${path}/${pointerToken(key)}`, changes);
    return;
  }
  changes.push({
    operation: before === undefined ? "add" : after === undefined ? "remove" : "replace",
    path: path || "/",
    before: clone(before),
    after: clone(after),
  });
}

export function canonicalDiff(before, after) {
  const changes = [];
  diffValues(before, after, "", changes);
  return Object.freeze({
    format: CANONICAL_DIFF_FORMAT,
    format_version: CANONICAL_DIFF_VERSION,
    change_count: changes.length,
    changes: clone(changes),
  });
}

export function createResolutionLedger({ clock } = {}) {
  return {
    format: RESOLUTION_LEDGER_FORMAT,
    format_version: RESOLUTION_LEDGER_VERSION,
    created_at: timestamp(clock),
    head_record_hash: null,
    records: [],
  };
}

function recordBody(record) {
  const { record_hash: ignored, ...body } = record;
  return body;
}

export async function verifyResolutionLedger(ledger, { workspace, cryptoImpl } = {}) {
  if (!ledger || ledger.format !== RESOLUTION_LEDGER_FORMAT || ledger.format_version !== RESOLUTION_LEDGER_VERSION
      || !validDate(ledger.created_at) || !Array.isArray(ledger.records)) {
    fail("INVALID_RESOLUTION_LEDGER", "Resolution ledger format or metadata is invalid.");
  }
  let previousHash = null;
  const recordIds = new Set();
  for (let index = 0; index < ledger.records.length; index += 1) {
    const record = ledger.records[index];
    if (record.sequence !== index + 1 || record.previous_record_hash !== previousHash || recordIds.has(record.record_id)) {
      fail("RESOLUTION_LEDGER_CHAIN_BROKEN", "Resolution record sequence, identity, or linkage is invalid.", { sequence: index + 1 });
    }
    recordIds.add(record.record_id);
    if (!validDate(record.occurred_at) || !/^[a-f0-9]{64}$/.test(record.record_hash)
        || !/^[a-f0-9]{64}$/.test(record.diff_checksum)
        || !/^[a-f0-9]{64}$/.test(record.proposal_checksum)) {
      fail("INVALID_RESOLUTION_RECORD", "Resolution record provenance is malformed.", { sequence: index + 1 });
    }
    reviewerSnapshot(record.reviewer);
    if (!clean(record.rationale) || record.validation?.valid !== true || record.validation?.error_count !== 0) {
      fail("INVALID_RESOLUTION_RECORD", "Committed resolutions require rationale and a clean validation snapshot.", { sequence: index + 1 });
    }
    if (workspace) {
      if (record.workspace_id !== workspace.workspace_id) {
        fail("RESOLUTION_WORKSPACE_MISMATCH", "Resolution record belongs to another workspace.");
      }
      const committed = workspace.revisions.find((revision) => revision.revision_id === record.committed_revision_id);
      const base = workspace.revisions.find((revision) => revision.revision_id === record.base_revision_id);
      if (!committed || !base || committed.parent_revision_id !== base.revision_id
          || committed.resolution_record_id !== record.record_id
          || committed.payload_checksum !== record.committed_payload_checksum) {
        fail("RESOLUTION_REVISION_MISMATCH", "Resolution record no longer matches immutable revision history.", { sequence: index + 1 });
      }
      const diff = canonicalDiff(base.canonical_payload, committed.canonical_payload);
      if (diff.change_count !== record.change_count || await sha256(diff, cryptoImpl) !== record.diff_checksum) {
        fail("RESOLUTION_DIFF_MISMATCH", "Resolution diff no longer matches its committed revision.", { sequence: index + 1 });
      }
      if (record.transaction?.type === "revision_restore") {
        validateRestoreTransaction(record.transaction);
        const source = workspace.revisions.find((revision) => revision.revision_id === record.transaction.source_revision_id);
        if (!source
            || source.payload_checksum !== record.transaction.source_payload_checksum
            || source.kind !== record.transaction.source_revision_kind
            || committed.kind !== "restored_revision"
            || committed.restored_from_revision_id !== source.revision_id
            || committed.payload_checksum !== source.payload_checksum) {
          fail("RESTORE_PROVENANCE_MISMATCH", "Restore provenance no longer matches immutable revision history.", { sequence: index + 1 });
        }
      } else if (record.transaction !== undefined || committed.kind !== "committed_resolution"
          || committed.restored_from_revision_id !== undefined) {
        fail("INVALID_RESTORE_PROVENANCE", "Resolution and restore revision semantics are inconsistent.", { sequence: index + 1 });
      }
    }
    const expected = await sha256(recordBody(record), cryptoImpl);
    if (expected !== record.record_hash) {
      fail("RESOLUTION_RECORD_HASH_MISMATCH", "A resolution record failed integrity verification.", { sequence: index + 1 });
    }
    previousHash = record.record_hash;
  }
  if (ledger.head_record_hash !== previousHash) {
    fail("RESOLUTION_LEDGER_HEAD_MISMATCH", "Resolution ledger head does not match its record chain.");
  }
  return clone(ledger);
}

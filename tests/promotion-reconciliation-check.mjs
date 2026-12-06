// Each refusal below protects a proof boundary; --mutations removes each
// boundary in an isolated module and requires this same behavioral check to fail.
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import { spawnSync } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import { createWorkspace, createWorkspaceBundle, canonicalStringify, sha256 } from "../src/core/workspace-contract.js";
import { prepareRevisionRestore } from "../src/core/revision-history.js";
import { commitResolution } from "../src/core/resolution-transaction.js";
import { createDossier, addSource, addExcerpt, checkExcerpt, linkAnalysis, addPromotion, editExcerpt } from "../src/core/research-dossier.js";
const promotion = await import(process.env.PROMOTION_MODULE || "../src/core/promotion.js");
const { preparePromotion, reconcilePromotionPointers } = promotion;
const clock = () => "2026-11-30T12:00:00.000Z";
const idFactory = prefix => `${prefix}_${crypto.randomUUID()}`;
const options = { clock, idFactory };
const validate = () => ({ valid: true, errors: [], warnings: [] });
const sample = JSON.parse(await fs.readFile(new URL("../fixtures/sample-analysis-en.json", import.meta.url)));
const bioSample = JSON.parse(await fs.readFile(new URL("../fixtures/sample-analysis-bio-en.json", import.meta.url)));
async function fixture(kind = "new", lens = "strategic") {
  const analysis = lens === "strategic" ? sample : bioSample;
  const original = await createWorkspace({ analysis, ...options });
  let dossier = await createDossier({ framing: { question: "Recovery proof" }, ...options });
  dossier = await addSource(dossier, { title: "Report", url: "https://example.org/report" }, options);
  dossier = await addExcerpt(dossier, dossier.sources[0].source_id, { text: "Checked excerpt", locator: "p. 3" }, options);
  dossier = await checkExcerpt(dossier, dossier.excerpts[0], { status: "matches", reason: "Read the page" }, options);
  dossier = await linkAnalysis(dossier, { workspace_id: original.workspace_id, revision_id: original.head_revision_id, payload_checksum: original.revisions[0].payload_checksum }, options);
  const basis = { text: dossier.excerpts[0].text, locator: "p. 3", source: { title: "Report", url: "https://example.org/report", source_date: "" } };
  const payload = structuredClone(analysis);
  const item = kind === "new" ? { ...payload.evidence.items[0], id: "E999", claim: "A person edited this claim" } : payload.evidence.items[0];
  if (kind === "new") payload.evidence.items.push(item);
  else item[lens === "strategic" ? "source_note" : "source_locator"] = "p. 3";
  const context = { dossier_id: dossier.dossier_id, excerpt_id: dossier.excerpts[0].excerpt_id, source_id: dossier.sources[0].source_id, evidence_id: item.id, kind, basis };
  const prepared = await preparePromotion(original, payload, { ...options, validate, dossier, promotion: context });
  const workspace = await commitResolution(prepared.workspace, prepared.proposal, { ...options, validate, reviewer: { reviewer_id: "reviewer-local", display_name: "Analyst" }, rationale: "Checked and approved", approved: true });
  return { original, workspace, dossier, context, prepared };
}
const reconcile = (w, d) => reconcilePromotionPointers(w, d, { clock });
async function refused(workspace, dossier, label) {
  const before = canonicalStringify(dossier);
  const result = await reconcile(workspace, dossier);
  assert.equal(canonicalStringify(result.dossier), before, `${label}: must not write a pointer`);
  assert.ok(result.repairs.length, `${label}: must remain an explicit repair`);
}
for (const lens of ["strategic", "biopolitical"]) for (const kind of ["new", "fill"]) {
  const f = await fixture(kind, lens);
  const before = canonicalStringify(f.workspace);
  const result = await reconcile(f.workspace, f.dossier);
  assert.equal(result.repairs.length, 0);
  assert.equal(result.reconciled, 1, `${kind}: interrupted second write recovered`);
  assert.deepEqual(result.dossier.excerpts[0].promotions, [{ workspace_id: f.workspace.workspace_id, revision_id: f.workspace.head_revision_id, evidence_id: f.context.evidence_id, kind, promoted_at: clock(), changed_since: false }]);
  const rerun = await reconcile(f.workspace, result.dossier);
  assert.strictEqual(rerun.dossier, result.dossier, "already reconciled: preserve object and revision");
  assert.equal(rerun.reconciled, 0);
  assert.equal(canonicalStringify(f.workspace), before, "never edit canonical state, draft or ledgers");
}
const f = await fixture();
const receipt = f.workspace.metadata.promotion_receipts[0];
// A receipt must not offer an oracle for guessed case text, even with its ids.
const { checksum: originalCaseChecksum, ...alternativeBody } = structuredClone(f.dossier);
alternativeBody.excerpts[0].text = "A different guess";
const alternativeDossier = { ...alternativeBody, checksum: { algorithm: "SHA-256", value: await sha256(canonicalStringify(alternativeBody)) } };
const changedBasis = await preparePromotion(f.original, f.prepared.workspace.working_draft.canonical_payload, {
  ...options, validate, dossier: alternativeDossier, promotion: { ...f.context, basis: { ...f.context.basis, text: "A different guess" } },
});
assert.notEqual(changedBasis.proposal.promotion.basis_checksum, receipt.promotion.basis_checksum, "same revision with diverged content must have a different commitment");
const guessedBasis = await preparePromotion(f.original, f.prepared.workspace.working_draft.canonical_payload, {
  ...options, validate, dossier: f.dossier, promotion: { ...f.context, basis: { text: "A different guess" } },
});
assert.equal(guessedBasis.proposal.promotion.basis_checksum, receipt.promotion.basis_checksum, "an excerpt guess alone cannot reproduce or change the full-dossier commitment");
assert.notEqual(receipt.promotion.basis_checksum, `revision-sha256:${await sha256(f.context.basis)}`, "receipt is not an excerpt-only guessing oracle");
const diverged = await reconcile(f.workspace, alternativeDossier);
assert.equal(diverged.dossier.excerpts[0].promotions[0].changed_since, true, "diverged copy at the same revision is flagged");
const exported = await createWorkspaceBundle(f.workspace);
function assertContextShape(context) {
  assert.deepEqual(Object.keys(context).sort(), ["basis_checksum", "dossier_id", "evidence_id", "excerpt_id", "kind", "source_id"]);
  assert.match(context.basis_checksum, /^revision-sha256:[a-f0-9]{64}$/);
}
for (const entry of exported.workspace.metadata.promotion_receipts) {
  assert.deepEqual(Object.keys(entry).sort(), ["base_revision_id", "draft_checksum", "integrity_checksum", "promotion", "proposal_checksum", "proposal_id", "workspace_id"]);
  assertContextShape(entry.promotion);
}
for (const entry of exported.workspace.resolution_ledger.records) if (entry.promotion) assertContextShape(entry.promotion);
assert.ok(!JSON.stringify(await createWorkspaceBundle(f.workspace)).includes("Checked excerpt"), "bundle excludes private excerpt text");
assert.ok(!JSON.stringify(receipt).includes("https://example.org/report"), "receipt excludes raw source fields");
const deleted = await import("../src/core/research-dossier.js").then(d => d.removeSource(f.dossier, f.dossier.sources[0], f.dossier.excerpts, options));
assert.deepEqual((await reconcile(f.workspace, deleted)).repairs, [], "intentional source/excerpt deletion retires receipt");
const laterClock = () => "2026-12-01T10:00:00.000Z";
assert.equal((await reconcilePromotionPointers(f.workspace, f.dossier, { clock: laterClock })).dossier.updated_at, laterClock());

// Deliberately re-sign local input to exercise semantic proof guards rather
// than merely stopping every negative case at a checksum mismatch.
async function changedReceipt(change) {
  const workspace = structuredClone(f.workspace);
  const proposal = workspace.metadata.promotion_receipts[0];
  change(proposal);
  const { integrity_checksum, ...body } = proposal;
  proposal.integrity_checksum = await sha256(body);
  const record = workspace.resolution_ledger.records[0];
  record.proposal_checksum = proposal.proposal_checksum;
  record.promotion = structuredClone(proposal.promotion);
  const { record_hash, ...recordBody } = record;
  record.record_hash = await sha256(recordBody);
  workspace.resolution_ledger.head_record_hash = record.record_hash;
  return workspace;
}
await refused(f.prepared.workspace, f.dossier, "uncommitted proposal");
const corrupt = structuredClone(f.workspace);
corrupt.revisions.at(-1).canonical_payload.evidence.items.at(-1).claim = "corrupt";
await refused(corrupt, f.dossier, "workspace integrity");
const corruptCase = structuredClone((await reconcile(f.workspace, f.dossier)).dossier);
corruptCase.excerpts[0].text = "corrupt";
await refused(f.workspace, corruptCase, "dossier integrity");
const tampered = structuredClone(f.workspace);
tampered.metadata.promotion_receipts[0].integrity_checksum = "forged";
await refused(tampered, f.dossier, "receipt integrity");
const unbound = structuredClone(f.workspace);
const { integrity_checksum, ...body } = receipt;
body.proposal_checksum = "a".repeat(64);
unbound.metadata.promotion_receipts = [{ ...body, integrity_checksum: await sha256(body) }];
await refused(unbound, f.dossier, "receipt must bind to committed ledger checksum");
const contextUnbound = structuredClone(f.workspace);
contextUnbound.metadata.promotion_receipts[0].promotion.basis_checksum = "revision-sha256:" + "a".repeat(64);
const { integrity_checksum: ignoredContextIntegrity, ...contextBody } = contextUnbound.metadata.promotion_receipts[0];
contextUnbound.metadata.promotion_receipts[0].integrity_checksum = await sha256(contextBody);
await refused(contextUnbound, f.dossier, "receipt context must bind to ledger");

await refused(await changedReceipt(p => { p.workspace_id = "another-workspace"; }), f.dossier, "revision anchors");
const missingSource = await changedReceipt(p => { p.promotion.source_id = "another-source"; });
assert.equal((await reconcile(missingSource, f.dossier)).repairs[0].code, "PROMOTION_SOURCE_MISSING");
const secondSourceCase = await addSource(f.dossier, { title: "Second source" }, options);
await refused(await changedReceipt(p => { p.promotion.source_id = secondSourceCase.sources[1].source_id; }), secondSourceCase, "excerpt identity");
await refused(await changedReceipt(p => { p.base_revision_id = "wrong-base"; }), f.dossier, "base anchor");
await refused(await changedReceipt(p => { p.draft_checksum = "b".repeat(64); }), f.dossier, "draft anchor");

const legacyBasis = await changedReceipt(p => { p.promotion.basis_checksum = "a".repeat(64); });
await refused(legacyBasis, f.dossier, "legacy text hash requires manual repair");
assert.equal((await reconcile(legacyBasis, f.dossier)).repairs[0].code, "PROMOTION_BASIS_AMBIGUOUS");
await refused(await changedReceipt(p => { p.promotion.basis_checksum = "revision-sha256:bad"; }), f.dossier, "malformed revision commitment");
await refused(await changedReceipt(p => { delete p.promotion.basis_checksum; }), f.dossier, "original basis required");
await refused(await changedReceipt(p => { p.promotion.kind = "fill"; }), f.dossier, "evidence delta");
const bounds = await fixture();
const large = structuredClone(sample);
const largeId = "E".repeat(201);
large.evidence.items.push({ ...sample.evidence.items[0], id: largeId });
const largePrepared = await preparePromotion(bounds.original, large, { ...options, validate, dossier: bounds.dossier, promotion: { ...bounds.context, evidence_id: largeId } });
const largeCommitted = await commitResolution(largePrepared.workspace, largePrepared.proposal, { ...options, validate, reviewer: { reviewer_id: "local", display_name: "Analyst" }, rationale: "Approved", approved: true });
await refused(largeCommitted, bounds.dossier, "pointer bounds");
const other = await fixture();
const isolated = await reconcile(f.workspace, other.dossier);
assert.strictEqual(isolated.dossier, other.dossier, "case isolation: never use another dossier's excerpt");
assert.deepEqual(isolated.repairs, [], "other case must not receive this case's repair state");
const foreignReceipt = structuredClone(f.workspace);
foreignReceipt.metadata.promotion_receipts.push({ ...other.workspace.metadata.promotion_receipts[0], proposal_checksum: "corrupt" });
assert.deepEqual((await reconcile(foreignReceipt, f.dossier)).repairs, [], "foreign receipt corruption stays isolated");
// Same dossier identity, valid checksum, but no link to this workspace.
const { checksum, ...unlinkedBody } = f.dossier;
unlinkedBody.analyses = [];
const unlinked = { ...unlinkedBody, checksum: { algorithm: "SHA-256", value: await sha256(canonicalStringify(unlinkedBody)) } };
await refused(f.workspace, unlinked, "case linkage");
const edited = await editExcerpt(f.dossier, f.dossier.excerpts[0], { text: "Edited after commit" }, options);
const changed = await reconcile(f.workspace, edited);
assert.equal(changed.dossier.excerpts[0].promotions[0].changed_since, true, "receipt keeps the original basis");
const conflict = await addPromotion(f.dossier, f.context.excerpt_id, { workspace_id: f.workspace.workspace_id, evidence_id: f.context.evidence_id, revision_id: f.original.head_revision_id, kind: "fill" }, f.context.basis, options);
await refused(f.workspace, conflict, "existing pointer conflict");
const wrongKind = await addPromotion(f.dossier, f.context.excerpt_id, { workspace_id: f.workspace.workspace_id, revision_id: f.workspace.head_revision_id, evidence_id: f.context.evidence_id, kind: "fill" }, f.context.basis, options);
await refused(f.workspace, wrongKind, "same revision wrong pointer kind");
const { checksum: ignoredChecksum, ...wrongLinkBody } = structuredClone(f.dossier);
wrongLinkBody.analyses[0].payload_checksum = "b".repeat(64);
await refused(f.workspace, { ...wrongLinkBody, checksum: { algorithm: "SHA-256", value: await sha256(canonicalStringify(wrongLinkBody)) } }, "case payload checksum");

let full = f.dossier;
for (let index = 0; index < 10; index += 1) full = await addPromotion(full, f.context.excerpt_id, { workspace_id: "another-workspace", revision_id: "revision", evidence_id: `E${index}`, kind: "new" }, f.context.basis, options);
await refused(f.workspace, full, "full pointer list");
const duplicate = structuredClone(f.workspace);
duplicate.metadata.promotion_receipts.push(structuredClone(receipt));
assert.equal((await reconcile(duplicate, f.dossier)).dossier.excerpts[0].promotions?.length || 0, 1, "duplicate receipts produce one pointer");
// Two distinct approved fills for the same excerpt/item cannot pick a winner.
const fill = await fixture("fill");
const nextPayload = structuredClone(fill.workspace.working_draft.canonical_payload);
nextPayload.evidence.items[0].source_date = "2026-01-01";
const next = await preparePromotion(fill.workspace, nextPayload, { ...options, validate, dossier: fill.dossier, promotion: fill.context });
const twice = await commitResolution(next.workspace, next.proposal, { ...options, validate, reviewer: { reviewer_id: "local", display_name: "Analyst" }, rationale: "Approved again", approved: true });
await refused(twice, fill.dossier, "ambiguous commits");
const latestPointer = await addPromotion(fill.dossier, fill.context.excerpt_id, { workspace_id: twice.workspace_id, revision_id: twice.head_revision_id, evidence_id: fill.context.evidence_id, kind: "fill" }, fill.context.basis, options);
const latestResult = await reconcile(twice, latestPointer);
assert.deepEqual(latestResult.repairs, [], "latest saved fill retires earlier receipts");
assert.strictEqual(latestResult.dossier, latestPointer);

// Recover multiple independent receipts in ONE dossier revision (repository CAS).
const nextNewPayload = structuredClone(f.workspace.working_draft.canonical_payload);
nextNewPayload.evidence.items.push({ ...sample.evidence.items[0], id: "E1000" });
const nextNew = await preparePromotion(f.workspace, nextNewPayload, { ...options, validate, dossier: f.dossier, promotion: { ...f.context, evidence_id: "E1000" } });
const multi = await commitResolution(nextNew.workspace, nextNew.proposal, { ...options, validate, reviewer: { reviewer_id: "local", display_name: "Analyst" }, rationale: "Approved new", approved: true });
const duplicatePayload = structuredClone(f.original.working_draft.canonical_payload);
duplicatePayload.evidence.items.push({ ...sample.evidence.items[0], id: "E999" }, { ...sample.evidence.items[0], id: "E999" });
const duplicatePrepared = await preparePromotion(f.original, duplicatePayload, { ...options, validate, dossier: f.dossier, promotion: f.context });
const duplicateCommitted = await commitResolution(duplicatePrepared.workspace, duplicatePrepared.proposal, { ...options, validate, reviewer: { reviewer_id: "local", display_name: "Analyst" }, rationale: "Duplicate input", approved: true });
await refused(duplicateCommitted, f.dossier, "duplicate committed evidence ids");
// A valid restored revision passes workspace integrity but is not a promotion.
const restored = await prepareRevisionRestore(fill.workspace, { ...options, validate, sourceRevisionId: fill.original.head_revision_id });
const restoredWorkspace = await commitResolution(restored.workspace, restored.proposal, { ...options, validate, reviewer: { reviewer_id: "local", display_name: "Analyst" }, rationale: "Restore", approved: true });
const restoredRecord = restoredWorkspace.resolution_ledger.records.at(-1);
const restoreReceipt = { ...fill.workspace.metadata.promotion_receipts[0], proposal_id: restoredRecord.proposal_id, proposal_checksum: restoredRecord.proposal_checksum, base_revision_id: restoredRecord.base_revision_id, draft_checksum: restoredRecord.committed_payload_checksum };
const { integrity_checksum: ignoredIntegrity, ...restoreBody } = restoreReceipt;
restoreReceipt.integrity_checksum = await sha256(restoreBody);
restoredWorkspace.metadata.promotion_receipts = [restoreReceipt];
restoredRecord.promotion = structuredClone(restoreReceipt.promotion);
const { record_hash: ignoredHash, ...restoreRecordBody } = restoredRecord;
restoredRecord.record_hash = await sha256(restoreRecordBody);
restoredWorkspace.resolution_ledger.head_record_hash = restoredRecord.record_hash;
await refused(restoredWorkspace, fill.dossier, "restored revision is not a promotion");
const batch = await reconcile(multi, f.dossier);
assert.equal(batch.reconciled, 2);
assert.equal((await reconcilePromotionPointers(multi, f.dossier, { clock: laterClock })).dossier.updated_at, laterClock(), "batch recovery uses current time too");
assert.equal(batch.dossier.revision, f.dossier.revision + 1, "one save revision for batch");
assert.strictEqual((await reconcile(multi, batch.dossier)).dossier, batch.dossier);
// Re-sign a branching local history: each distinct receipt has an immutable
// committed revision and ledger record. No 100-fold production fixture setup.
async function receiptHistory(fixture, count = 100, prefix = "cap") {
  const workspace = structuredClone(fixture.workspace);
  const templateRecord = workspace.resolution_ledger.records[0];
  const templateRevision = workspace.revisions.at(-1);
  const templateReceipt = workspace.metadata.promotion_receipts[0];
  workspace.revisions = [structuredClone(workspace.revisions[0])];
  workspace.resolution_ledger.records = [];
  workspace.metadata.promotion_receipts = [];
  let previousHash = null;
  for (let index = 0; index < count; index += 1) {
    const revisionId = `revision-${prefix}-${index}`;
    const record = { ...structuredClone(templateRecord), record_id: `record-${prefix}-${index}`, sequence: index + 1, previous_record_hash: previousHash,
      proposal_id: `proposal-${prefix}-${index}`, proposal_checksum: await sha256({ history: prefix, proposal: index }), committed_revision_id: revisionId };
    const { record_hash, ...recordBody } = record;
    record.record_hash = await sha256(recordBody);
    previousHash = record.record_hash;
    workspace.resolution_ledger.records.push(record);
    workspace.revisions.push({ ...structuredClone(templateRevision), revision_id: revisionId, resolution_record_id: record.record_id });
    const entry = { ...structuredClone(templateReceipt), proposal_id: record.proposal_id, proposal_checksum: record.proposal_checksum };
    const { integrity_checksum, ...entryBody } = entry;
    entry.integrity_checksum = await sha256(entryBody);
    workspace.metadata.promotion_receipts.push(entry);
  }
  workspace.resolution_ledger.head_record_hash = previousHash;
  workspace.head_revision_id = workspace.revisions.at(-1).revision_id;
  workspace.working_draft.base_revision_id = workspace.head_revision_id;
  return workspace;
}
const capped = await receiptHistory(f);
const saved = await addPromotion(f.dossier, f.context.excerpt_id, { workspace_id: capped.workspace_id, revision_id: capped.head_revision_id, evidence_id: f.context.evidence_id, kind: "new" }, f.context.basis, options);
const thirdPayload = structuredClone(capped.working_draft.canonical_payload);
thirdPayload.evidence.items.push({ ...sample.evidence.items[0], id: "E1001" });
const prepareNext = (workspace, dossier = f.dossier, context = f.context) => preparePromotion(workspace, thirdPayload, { ...options, validate, dossier, promotion: { ...context, evidence_id: "E1001" } });
async function allowedNext(workspace, dossier = f.dossier, context = f.context) {
  let next;
  await assert.doesNotReject(async () => { next = await prepareNext(workspace, dossier, context); }, "excluded or retired receipts must not block promotion");
  return next;
}
const cappedNext = await allowedNext(capped, saved);
assert.equal(cappedNext.workspace.metadata.promotion_receipts.length, 100, "prune oldest retired receipt to enforce the per-case cap");
assert.ok(!cappedNext.workspace.metadata.promotion_receipts.some(r => r.proposal_id === "proposal-cap-0"), "oldest retired receipt is pruned first");
await assert.rejects(() => prepareNext(capped), error => error.code === "PROMOTION_RECEIPT_LIMIT", "100 distinct current-case recovery proofs must never be evicted");
const otherLinked = await linkAnalysis(other.dossier, { workspace_id: f.workspace.workspace_id, revision_id: f.original.head_revision_id, payload_checksum: f.original.revisions[0].payload_checksum }, options);
const foreignPrepared = await preparePromotion(f.original, f.prepared.workspace.working_draft.canonical_payload, { ...options, validate, dossier: otherLinked, promotion: other.context });
const foreignCommitted = await commitResolution(foreignPrepared.workspace, foreignPrepared.proposal, { ...options, validate, reviewer: { reviewer_id: "local", display_name: "Analyst" }, rationale: "Approved other case", approved: true });
const foreign = await receiptHistory({ workspace: foreignCommitted }, 100, "foreign");
assert.equal((await reconcile(foreign, otherLinked)).repairs[0].code, "PROMOTION_COMMIT_AMBIGUOUS", "foreign history contains valid distinct committed proofs for the same workspace");
assert.equal((await allowedNext(foreign)).workspace.metadata.promotion_receipts.length, 101, "100 other-case receipts cannot block this case");
const mixed = structuredClone(capped);
mixed.revisions.push(...structuredClone(foreign.revisions.slice(1)));
// Rechain both independently committed branches into one valid workspace ledger.
for (const foreignRecord of foreign.resolution_ledger.records) {
  const { record_hash, ...body } = structuredClone(foreignRecord);
  body.sequence = mixed.resolution_ledger.records.length + 1;
  body.previous_record_hash = mixed.resolution_ledger.head_record_hash;
  const record = { ...body, record_hash: await sha256(body) };
  mixed.resolution_ledger.records.push(record);
  mixed.resolution_ledger.head_record_hash = record.record_hash;
}
mixed.metadata.promotion_receipts.unshift(...structuredClone(foreign.metadata.promotion_receipts));
const mixedNext = await allowedNext(mixed, saved);
assert.equal(mixedNext.workspace.metadata.promotion_receipts.length, 200, "mixed other-case and retired receipts use the current-case cap");
assert.equal(mixedNext.workspace.metadata.promotion_receipts.filter(r => r.promotion.dossier_id === other.dossier.dossier_id).length, 100, "all other-case receipts are preserved");
for (const [label, entries] of [
  ["invalid", Array.from({ length: 100 }, () => ({ ...receipt, integrity_checksum: "bad" }))],
  ["legacy-ambiguous", Array.from({ length: 100 }, () => structuredClone(legacyBasis.metadata.promotion_receipts[0]))],
  ["duplicate", Array.from({ length: 100 }, () => structuredClone(receipt))],
]) {
  const workspace = structuredClone(label === "legacy-ambiguous" ? legacyBasis : f.workspace);
  workspace.metadata.promotion_receipts = entries;
  const next = await allowedNext(workspace);
  assert.equal(next.workspace.metadata.promotion_receipts.length, 101, `${label} receipts cannot permanently block this case or be discarded`);
}
const invalidPointerHistory = await receiptHistory({ workspace: largeCommitted });
assert.equal((await allowedNext(invalidPointerHistory, bounds.dossier, bounds.context)).workspace.metadata.promotion_receipts.length, 101, "100 invalid pointer proofs cannot block capacity");
const legacyHistory = await receiptHistory({ ...f, workspace: legacyBasis });
assert.equal((await allowedNext(legacyHistory)).workspace.metadata.promotion_receipts.length, 101, "100 distinct legacy-ambiguous receipts also stay outside the count");
const withPending = await commitResolution(cappedNext.workspace, cappedNext.proposal, { ...options, validate, reviewer: { reviewer_id: "local", display_name: "Analyst" }, rationale: "Approved pending recovery", approved: true });
const fourthPayload = structuredClone(thirdPayload);
fourthPayload.evidence.items.push({ ...sample.evidence.items[0], id: "E1002" });
const prunedWithPending = await preparePromotion(withPending, fourthPayload, { ...options, validate, dossier: saved, promotion: { ...f.context, evidence_id: "E1002" } });
assert.equal(prunedWithPending.workspace.metadata.promotion_receipts.length, 100);
assert.ok(prunedWithPending.workspace.metadata.promotion_receipts.some(r => r.proposal_id === cappedNext.proposal.proposal_id), "pruning retired receipts preserves the distinct pending proof");
assert.equal((await reconcile(prunedWithPending.workspace, saved)).reconciled, 1, "the preserved pending receipt still recovers");
const pendingMixed = structuredClone(mixed);
await assert.rejects(() => prepareNext(pendingMixed), error => error.code === "PROMOTION_RECEIPT_LIMIT", "other-case receipts cannot hide 100 distinct pending current-case proofs");
const retiredByDeletion = await allowedNext(capped, deleted);
assert.equal(retiredByDeletion.workspace.metadata.promotion_receipts.length, 100, "intentional deletion permits receipt pruning");
const originalSaved = (await reconcile(f.workspace, f.dossier)).dossier;
const legacySaved = await reconcile(legacyBasis, originalSaved);
assert.deepEqual(legacySaved.repairs, [], "legacy receipts do not disturb already saved pointers");
const superseded = await receiptHistory(fill);
const latestFill = await addPromotion(fill.dossier, fill.context.excerpt_id, { workspace_id: superseded.workspace_id, revision_id: superseded.head_revision_id, evidence_id: fill.context.evidence_id, kind: "fill" }, fill.context.basis, options);
const supersededNext = await preparePromotion(superseded, thirdPayload, { ...options, validate, dossier: latestFill, promotion: { ...fill.context, kind: "new", evidence_id: "E1001" } });
assert.equal(supersededNext.workspace.metadata.promotion_receipts.length, 100, "saved latest pointer permits superseded receipt pruning");
// Legacy workspaces provide no promotion attribution: similar text is never proof.
const legacy = structuredClone(f.workspace);
delete legacy.metadata.promotion_receipts;
assert.strictEqual((await reconcile(legacy, f.dossier)).dossier, f.dossier);
assert.deepEqual((await reconcile(legacy, f.dossier)).repairs, [], "legacy absence is not a fabricated recovery state");
console.log("Promotion reconciliation: committed new/fill, integrity, binding, conflict, duplicate, case isolation and no-op rerun passed.");

if (process.argv.includes("--mutations")) {
  const sourceURL = new URL("../src/core/promotion.js", import.meta.url);
  const source = await fs.readFile(sourceURL, "utf8");
  const guards = [
    ["workspace integrity", "await verifyWorkspace(workspace, { cryptoImpl }); // proof: workspace integrity", "// removed workspace check"],
    ["dossier integrity", "await verifyDossier(dossier, { cryptoImpl }); // proof: dossier integrity", "// removed dossier check"],
    ["receipt integrity", 'if (await sha256(body, cryptoImpl) !== integrity_checksum) throw new Error("Receipt integrity");', ""],
    ["case isolation", 'if (context && context.dossier_id !== dossier.dossier_id) continue;', ""],
    ["committed binding", 'record.proposal_id === receipt.proposal_id && record.proposal_checksum === proposal_checksum', 'record.proposal_id === receipt.proposal_id'],
    ["revision anchors", /if \(receipt.workspace_id[\s\S]*?throw new Error\("Receipt anchors"\);/, ""],
    ["case linkage", /if \(!dossier.analyses.some[^\n]+throw new Error\("Case is not linked"\);/, ""],
    ["excerpt identity", /if \(excerpt.source_id[^\n]+throw new Error\("Excerpt\/source missing"\);/, ""],
    ["original basis", /if \(!\/\^[^\n]+throw new Error\("Invalid basis"\);/, ""],
    ["evidence delta", /if \(matches.length[\s\S]*?throw new Error\("Evidence change not isolated"\);/, ""],
    ["ambiguous commits", "if (candidates.filter(sameTarget).length !== 1)", "if (false)"],
    ["existing pointer and no-op", "if (existing) { // proof:", "if (false) { // proof:"],
    ["pointer conflict repair", /if \(existing.revision_id[^\n]+repair\(receipt, "PROMOTION_POINTER_CONFLICT"\);/, ""],
    ["duplicate receipt", "if (seen.has(proposal_checksum)) continue;", ""],
    ["legacy absence", "if (receipts === undefined) return result();", ""],
  ];
  guards.push(
    ["deleted excerpt retirement", "if (!excerpt) { if (eligible) relevantReceipts.push(receipt); retiredReceipts.push(receipt); continue; }", ""],
    ["latest pointer retirement", "if (existing?.revision_id === latest.pointer.revision_id && existing.kind === latest.pointer.kind) { retiredReceipts.push(receipt); continue; }", ""],
    ["context binding", /if \(canonicalStringify\(record.promotion\)[^\n]+throw new Error\("Receipt context binding"\);/, ""],
    ["single matches count", "matches.length !== 1 || ", ""],
    ["single revision kind", ' || revision.kind !== "committed_resolution"', ""],
    ["single draft anchor", "record.committed_payload_checksum !== receipt.draft_checksum || ", ""],
    ["single base anchor", " || record.base_revision_id !== receipt.base_revision_id", ""],
    ["single old count", '!(context.kind === "new" ? old.length === 0 : context.kind === "fill" && old.length === 1)', "false"],
    ["single existing kind", " || existing.kind !== pointer.kind", ""],
    ["single source exists", 'if (!source) fail("PROMOTION_SOURCE_MISSING", "The receipt names a missing source.");', ""],
    ["single case checksum", " && entry.payload_checksum === link.payload_checksum", ""],
  );
  guards.push(
    ["full dossier binding", "checksum: dossier.checksum.value", "checksum: undefined"],
    ["relevant receipt count", "let excess = relevant.size + 1", "let excess = receipts.length + 1"],
    ["legacy receipt exclusion", 'context.basis_checksum.startsWith("revision-sha256:")', "true"],
    ["pointer validity capacity", " && [workspace.workspace_id, revision.revision_id, context.evidence_id].every(pointerIdOk)", ""],
    ["text-free basis", "basis_checksum: await basisCommitment(dossier, cryptoImpl)", "basis_checksum: await sha256(promotion.basis, cryptoImpl)"],
    ["receipt projection", "const context = { dossier_id,", "const context = { ...promotion, dossier_id,"],
    ["legacy basis refusal", /if \(!context.basis_checksum\?\.startsWith[\s\S]*?continue;\r?\n    }/, ""],
    ["retired-only pruning", "excess > 0 && relevant.has(receipt) && retired.has(receipt)", "excess > 0 && relevant.has(receipt)"],
    ["receipt cap", /if \(excess > 0\) fail[^\n]+;/, ""],
    ["pruning enabled", "if (receipts.length >= PROMOTION_RECEIPT_LIMIT) {", "if (false) {"],
  );
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "promotion-mutations-"));
  assert.equal(path.dirname(path.resolve(tempDir)), path.resolve(os.tmpdir()));
  assert.ok(path.basename(tempDir).startsWith("promotion-mutations-"));
  const mutantURL = pathToFileURL(path.join(tempDir, "promotion.mjs"));
  try {
    for (const [name, pattern, replacement] of guards) {
      const mutant = source.replace(pattern, replacement);
      assert.ok(mutant !== source, `mutation matches ${name}`);
      await fs.writeFile(mutantURL, mutant.replace(/from "(\.\/[^" ]+)"/g, (_, relative) => `from "${new URL(relative, sourceURL).href}"`));
      const run = spawnSync(process.execPath, [fileURLToPath(import.meta.url)], {
        env: { ...process.env, PROMOTION_MODULE: mutantURL.href }, encoding: "utf8",
      });
      assert.equal(run.error, undefined, name);
      assert.notEqual(run.status, 0, `survived guard removal: ${name}`);
      assert.match(run.stderr, /AssertionError/, `must fail an assertion, not module setup: ${name}: ${run.stderr}`);
      console.log(`Guard removal caught: ${name}`);
    }
  } finally { await fs.rm(tempDir, { recursive: true, force: true }); }
}

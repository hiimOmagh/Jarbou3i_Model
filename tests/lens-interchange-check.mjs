import assert from "node:assert/strict";
import { computeGate } from "../src/core/mvp-gate.js";
import { normalizeAnalysis } from "../src/core/mvp-parser.js";
import { createWorkbenchWorkspaces, findLensPartner } from "../src/core/mvp-workspace.js";
import { createMemoryWorkspaceBackend, createWorkspaceRepository } from "../src/core/workspace-storage.js";
import { lensFixture, BIOPOLITICAL_FINDING } from "./helpers/lens-interchange.js";

const repository = createWorkspaceRepository({ backend: createMemoryWorkspaceBackend() });
const workspaces = createWorkbenchWorkspaces({ repository });
const create = (raw, options) => workspaces.create(raw, normalizeAnalysis(raw, { sourceAccess: "web" }), "web", [], options);

const original = await create(lensFixture());
const id = original.workspace.workspace_id;
original.analysis.evidence[0].status = "verified";
await workspaces.saveReview(original, true);
const originalSnapshot = structuredClone(original.workspace);

await assert.rejects(() => create(lensFixture(), { pairedFrom: id }), { code: "PAIR_UNAVAILABLE" });
assert.deepEqual(await repository.get(id), originalSnapshot);

const imports = await Promise.allSettled([
  create(lensFixture("biopolitical"), { pairedFrom: id }),
  create(lensFixture("biopolitical"), { pairedFrom: id }),
]);
assert.equal(imports.filter(({ status }) => status === "fulfilled").length, 1);
const failure = imports.find(({ status }) => status === "rejected");
assert.ok(["WRITE_CONFLICT", "PAIR_UNAVAILABLE"].includes(failure.reason.code));
const paired = await workspaces.restore(id);
assert.equal(paired.workspace.repository_revision, originalSnapshot.repository_revision + 1);
assert.deepEqual(paired.workspace.metadata.workbench_review, originalSnapshot.metadata.workbench_review);
assert.deepEqual(paired.workspace.working_draft, originalSnapshot.working_draft);
assert.deepEqual(paired.workspace.revisions, originalSnapshot.revisions);
assert.equal(paired.approved, true);

const { entries } = await workspaces.list();
assert.equal(entries.length, 2);
const entry = entries.find((item) => item.id === id);
const partner = findLensPartner(entries, entry);
assert.ok(partner && entry.pairId);
assert.equal(partner.pairId, entry.pairId);
assert.equal(partner.gate.mode, "needs_check");
assert.equal(partner.additions[0], BIOPOLITICAL_FINDING);
assert.equal(findLensPartner([entry], entry), null);
assert.equal(findLensPartner([entry, { ...partner, lens: entry.lens }], entry), null);

const other = await workspaces.restore(partner.id);
other.analysis.evidence[0].status = "verified";
await workspaces.saveReview(other, true);
assert.equal((await workspaces.restore(id)).approved, true);
const bundle = await workspaces.exportBundle(partner.id);
const emptyDevice = createWorkbenchWorkspaces({
  repository: createWorkspaceRepository({ backend: createMemoryWorkspaceBackend() }),
});
const loneImport = await emptyDevice.importBundle(bundle);
const loneEntries = (await emptyDevice.list()).entries;
assert.equal(loneImport.workspace.metadata.pairId, entry.pairId);
assert.equal(loneImport.approved, false);
assert.equal(findLensPartner(loneEntries, loneEntries[0]), null);

await workspaces.remove(partner.id, { expectedRevision: other.workspace.repository_revision });
assert.equal(findLensPartner((await workspaces.list()).entries, entry), null);
const reimported = await workspaces.importBundle(bundle);
assert.equal(reimported.approved, false);
assert.equal(reimported.workspace.metadata.pairId, entry.pairId);
assert.equal(findLensPartner((await workspaces.list()).entries, entry).id, partner.id);
assert.equal((await workspaces.restore(id)).approved, true);

const unsourced = lensFixture("biopolitical");
unsourced.layers[0].records.push({ id: "C2", title: "Unsourced claim" });
const blocked = normalizeAnalysis(unsourced, { sourceAccess: "web" });
blocked.evidence[0].status = "verified";
assert.equal(computeGate(blocked, blocked).mode, "needs_check");
assert.equal(computeGate(blocked).unsourced[0].id, "C2");
blocked.evidence[0].status = "waived";
assert.equal(computeGate(blocked, blocked).mode, "needs_check");
assert.equal(computeGate(blocked).waived, 1);

console.log("Lens interchange checks passed.");

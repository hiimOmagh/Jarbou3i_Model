import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { spawnSync } from "node:child_process";
const moduleUrl = new URL("../src/core/storage-health.js", import.meta.url);
const { inspectStorageHealth, requestStoragePersistence, decideStorageGuidance } = await import(process.env.STORAGE_HEALTH_MODULE || moduleUrl.href);

assert.equal((await inspectStorageHealth(undefined)).state, "unsupported");
assert.equal((await inspectStorageHealth({
  persisted: async () => true,
  estimate: async () => ({ usage: 10, quota: 100 }),
})).state, "persistent");
assert.equal((await inspectStorageHealth({
  persisted: async () => false,
  estimate: async () => ({ usage: 80, quota: 100 }),
})).state, "pressure");
assert.equal((await inspectStorageHealth({
  persisted: async () => false,
  estimate: async () => ({ usage: 95, quota: 100 }),
})).state, "critical");

let requested = false;
const granted = await requestStoragePersistence({
  persist: async () => { requested = true; return true; },
  persisted: async () => requested,
  estimate: async () => ({ usage: 1, quota: 100 }),
});
assert.equal(requested, true, "persistence request was not delegated to the browser");
assert.equal(granted.persisted, true, "granted persistence was not re-inspected");
const denied = await requestStoragePersistence({ persist: async () => false, persisted: async () => false });
assert.equal(denied.persistenceRequest, "denied");
const refused = await requestStoragePersistence({ persist: async () => { throw new Error("restricted"); } });
assert.equal(refused.persistenceRequest, "unavailable");

// Wrong priorities or removal of any safety guard must change an observable decision.
const ready = { ok: true, missingWorkspaceIds: [], corruptWorkspaceIds: [] };
const inputs = { health: denied, hasCases: true };
for (const [extra, expectedState, expectedAction] of [
  [{}, "denied", "chooseCase"],
  [{ health: granted }, "persistent", "chooseCase"],
  [{ health: { state: "critical" } }, "pressure", "chooseCase"],
  [{ health: { state: "unsupported" } }, "unknown", "chooseCase"],
  [{ writeError: { code: "STORAGE_QUOTA_EXCEEDED" } }, "quota", "chooseCase"],
  [{ writeError: { name: "QuotaExceededError" }, preflight: ready }, "quota", "exportBackup"],
  [{ preflight: ready }, "denied", "exportBackup"],
  [{ preflight: { ok: false, code: "PAIRED_BACKUP_INCOMPLETE" } }, "incomplete", "keepBackup"],
  [{ preflight: { ...ready, missingWorkspaceIds: ["missing"] } }, "incomplete", "keepBackup"],
  [{ preflight: { ...ready, corruptWorkspaceIds: ["damaged"] } }, "incomplete", "keepBackup"],
  [{ preflight: { ok: false, code: "PAIRED_BACKUP_CHANGED_DURING_EXPORT" } }, "changed", "checkCase"],
  [{ preflight: { ok: false, code: "READ_FAILED" } }, "backupFailed", "checkCase"],
  [{ preflight: { ok: false, code: "ARCHIVE_REFERENCE_TARGET_MISSING" }, recovery: { repairs: [{ code: "PROMOTION_POINTER_CONFLICT" }] } }, "repair", "keepBackup"],
  [{ preflight: ready, recovery: { repairs: [{ code: "PROMOTION_POINTER_CONFLICT" }] } }, "repair", "exportBackup"],
  [{ preflight: ready, recovery: { repairs: [], reconciled: 1 } }, "reconciled", "exportBackup"],
  [{ writeError: { code: "STORAGE_QUOTA_EXCEEDED" }, recovery: { repairs: [], reconciled: 1 } }, "quota", "chooseCase"],
  [{ writeError: { code: "STORAGE_QUOTA_EXCEEDED" }, exported: true }, "downloaded", "saveFile"],
  [{ health: { persisted: true, persistenceRequest: "denied" } }, "persistent", "chooseCase"],
  [{ selectedCase: true }, "denied", "checkCase"],
  [{ preflight: ready, busy: true }, "checking", "wait"],
  [{ preflight: ready, exported: true }, "downloaded", "saveFile"],
  [{ preflight: ready, hasCases: false }, "denied", "keepBackup"],
]) {
  const result = decideStorageGuidance({ ...inputs, ...extra });
  assert.equal(result.state, expectedState, JSON.stringify(extra));
  assert.equal(result.action, expectedAction, JSON.stringify(extra));
}
assert.equal(decideStorageGuidance().state, "unknown");
assert.equal(decideStorageGuidance({ health: { persisted: false, state: "best_effort" } }).state, "bestEffort");

const restricted = await inspectStorageHealth({
  persisted: async () => { throw new Error("restricted"); },
  estimate: async () => { throw new Error("restricted"); },
});
assert.equal(restricted.state, "best_effort", "restricted APIs were presented as durable storage");

console.log("Storage persistence, quota pressure, unsupported, and restricted-browser checks passed.");

if (process.argv.includes("--mutations")) {
  const source = (await fs.readFile(moduleUrl, "utf8")).replaceAll("\r\n", "\n");
  const guards = ["incomplete", "failed", "busy", "exported", "repair", "reconciled", "quota", "denied", "has-cases", "ready"];
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "storage-health-mutations-"));
  try {
    for (const guard of guards) {
      const pattern = new RegExp(`if \\(.*\\) \\{ // guard: ${guard}\\n`);
      assert.match(source, pattern, `missing mutation guard ${guard}`);
      const mutantUrl = pathToFileURL(path.join(tempDir, `${guard}.mjs`));
      await fs.writeFile(mutantUrl, source.replace(pattern, `if (false) { // guard: ${guard}\n`));
      const run = spawnSync(process.execPath, [fileURLToPath(import.meta.url)], {
        env: { ...process.env, STORAGE_HEALTH_MODULE: mutantUrl.href }, encoding: "utf8",
      });
      assert.equal(run.error, undefined);
      assert.notEqual(run.status, 0, `guard removal survived: ${guard}`);
      assert.match(run.stderr, /AssertionError/, run.stderr);
      console.log(`Guard removal caught: ${guard}`);
    }
  } finally { await fs.rm(tempDir, { recursive: true, force: true }); }
}

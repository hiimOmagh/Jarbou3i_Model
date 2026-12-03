/* Browser-storage durability and capacity diagnostics. */

const finiteNonNegative = (value) => Number.isFinite(value) && value >= 0;

export async function inspectStorageHealth(storageManager = globalThis.navigator?.storage) {
  if (!storageManager) {
    return Object.freeze({ supported: false, canPersist: false, persisted: null, usage: null, quota: null, usageRatio: null, state: "unsupported" });
  }
  let persisted = null;
  let usage = null;
  let quota = null;
  try {
    if (typeof storageManager.persisted === "function") persisted = Boolean(await storageManager.persisted());
  } catch { /* Unsupported or privacy-restricted browsers remain best effort. */ }
  try {
    if (typeof storageManager.estimate === "function") {
      const estimate = await storageManager.estimate();
      usage = finiteNonNegative(estimate?.usage) ? estimate.usage : null;
      quota = finiteNonNegative(estimate?.quota) && estimate.quota > 0 ? estimate.quota : null;
    }
  } catch { /* Capacity remains unknown rather than falsely healthy. */ }
  const usageRatio = usage !== null && quota !== null ? usage / quota : null;
  const state = usageRatio !== null && usageRatio >= 0.9
    ? "critical"
    : usageRatio !== null && usageRatio >= 0.75
      ? "pressure"
      : persisted === true
        ? "persistent"
        : "best_effort";
  return Object.freeze({ supported: true, canPersist: typeof storageManager.persist === "function", persisted, usage, quota, usageRatio, state });
}

export async function requestStoragePersistence(storageManager = globalThis.navigator?.storage) {
  if (!storageManager || typeof storageManager.persist !== "function") {
    return inspectStorageHealth(storageManager);
  }
  let persistenceRequest;
  try { persistenceRequest = await storageManager.persist() === true ? "granted" : "denied"; }
  catch { persistenceRequest = "unavailable"; }
  return Object.freeze({ ...await inspectStorageHealth(storageManager), persistenceRequest });
}

/** Read-only guidance. Only a successful paired preflight can offer full export. */
export function decideStorageGuidance({ health = {}, writeError, preflight, recovery, hasCases = false, selectedCase = false, busy = false, exported = false } = {}) {
  let action = "keepBackup";
  if (hasCases) { // guard: has-cases
    action = selectedCase ? "checkCase" : "chooseCase";
    if (preflight?.ok === true) { // guard: ready
      action = "exportBackup";
    }
  }
  const result = (state, next = action) => Object.freeze({ state, action: next });
  if (busy) { // guard: busy
    return result("checking", "wait");
  }
  if (preflight && (preflight.missingWorkspaceIds?.length || preflight.corruptWorkspaceIds?.length || ["PAIRED_BACKUP_INCOMPLETE", "PAIRED_BACKUP_CORRUPT_MEMBER"].includes(preflight.code))) { // guard: incomplete
    return result("incomplete", "keepBackup");
  }
  if (preflight?.ok === false) { // guard: failed
    if (recovery?.repairs?.length) return result("repair", "keepBackup");
    return result(preflight.code === "PAIRED_BACKUP_CHANGED_DURING_EXPORT" ? "changed" : "backupFailed", "checkCase");
  }
  if (exported) { // guard: exported
    return result("downloaded", "saveFile");
  }
  if (writeError?.code === "STORAGE_QUOTA_EXCEEDED" || writeError?.name === "QuotaExceededError") { // guard: quota
    return result("quota");
  }
  if (recovery?.repairs?.length) { // guard: repair
    return result("repair");
  }
  if (recovery?.reconciled > 0) { // guard: reconciled
    return result("reconciled");
  }
  if (health.persistenceRequest === "denied" && health.persisted !== true) { // guard: denied
    return result("denied");
  }
  if (["pressure", "critical"].includes(health.state)) return result("pressure");
  if (health.persisted === true) return result("persistent");
  return result(health.persisted === false ? "bestEffort" : "unknown");
}

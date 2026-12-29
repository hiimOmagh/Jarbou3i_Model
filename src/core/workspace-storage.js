/* Durable workspace storage abstraction with optimistic concurrency. */

import { compareWorkspaceDates, migrateWorkspace, verifyWorkspace, WorkspaceContractError, WORKSPACE_FORMAT } from "./workspace-contract.js";

export const WORKSPACE_DATABASE_NAME = "jarbou3i-model-workspaces";
export const WORKSPACE_DATABASE_VERSION = 2;
export const WORKSPACE_STORE_NAME = "workspaces";
export const RECOVERY_JOURNAL_STORE_NAME = "recovery-journal";
const WORKSPACE_OPEN_TIMEOUT_MS = 5000;

export class WorkspaceStorageError extends Error {
  constructor(code, message, cause) {
    super(message, cause ? { cause } : undefined);
    this.name = "WorkspaceStorageError";
    this.code = code;
  }
}

function storageError(code, message, cause) {
  return new WorkspaceStorageError(code, message, cause);
}

function currentRevision(workspace) {
  if (workspace?.format === WORKSPACE_FORMAT && workspace.format_version === 0) {
    const revision = workspace.repository_revision;
    return Number.isInteger(revision) && revision > 0 ? revision : 1;
  }
  return workspace?.repository_revision;
}

function assertWrite(current, { expectedRevision = null, createOnly = false }) {
  if (createOnly && current) throw storageError("WORKSPACE_EXISTS", "Workspace already exists.");
  if (expectedRevision !== null && currentRevision(current) !== expectedRevision) {
    throw storageError("WRITE_CONFLICT", "Workspace changed in another browser context.");
  }
}

export function requestResult(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || storageError("REQUEST_FAILED", "Storage request failed."));
  });
}

export function transactionDone(transaction) {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error || storageError("TRANSACTION_FAILED", "Storage transaction failed."));
    transaction.onabort = () => reject(transaction.error || storageError("TRANSACTION_ABORTED", "Storage transaction was interrupted."));
  });
}

export function mapStorageFailure(error) {
  if (error instanceof WorkspaceStorageError || error instanceof WorkspaceContractError) return error;
  if (error?.name === "QuotaExceededError") {
    return storageError("STORAGE_QUOTA_EXCEEDED", "Local workspace storage quota is exhausted.", error);
  }
  if (error?.name === "SecurityError" || error?.name === "InvalidStateError") {
    return storageError("STORAGE_UNAVAILABLE", "Durable local storage is unavailable.", error);
  }
  return storageError("STORAGE_FAILURE", "Durable local storage failed.", error);
}

// Creates every store, whichever backend opens the database first.
export function upgradeWorkspaceDatabase(database) {
  if (!database.objectStoreNames.contains(WORKSPACE_STORE_NAME)) {
    const store = database.createObjectStore(WORKSPACE_STORE_NAME, { keyPath: "workspace_id" });
    store.createIndex("updated_at", "metadata.updated_at", { unique: false });
    store.createIndex("archived_at", "metadata.archived_at", { unique: false });
  }
  if (!database.objectStoreNames.contains(RECOVERY_JOURNAL_STORE_NAME)) {
    const recoveryStore = database.createObjectStore(RECOVERY_JOURNAL_STORE_NAME, { keyPath: "workspace_id" });
    recoveryStore.createIndex("expires_at", "expires_at", { unique: false });
  }
}

export function createIndexedDbWorkspaceBackend({
  indexedDB = globalThis.indexedDB,
  databaseName = WORKSPACE_DATABASE_NAME,
} = {}) {
  let connection;

  async function open() {
    if (connection) return connection;
    if (!indexedDB?.open) throw storageError("STORAGE_UNAVAILABLE", "IndexedDB is unavailable.");
    let timer;
    let opened;
    try {
      const request = indexedDB.open(databaseName, WORKSPACE_DATABASE_VERSION);
      request.onupgradeneeded = () => upgradeWorkspaceDatabase(request.result);
      opened = requestResult(request);
      const interrupted = new Promise((_, reject) => {
        request.onblocked = () => {
          reject(storageError("STORAGE_BLOCKED", "IndexedDB is blocked by another connection."));
        };
        timer = setTimeout(() => {
          reject(storageError("STORAGE_OPEN_TIMEOUT", "Opening workspace storage timed out."));
        }, WORKSPACE_OPEN_TIMEOUT_MS);
      });
      const database = await Promise.race([opened, interrupted]);
      database.onversionchange = () => {
        database.close();
        if (connection === database) connection = undefined;
      };
      connection = database;
      return database;
    } catch (error) {
      // A blocked or timed-out request may still open a connection later.
      opened?.then((database) => database.close(), () => {});
      throw mapStorageFailure(error);
    } finally {
      clearTimeout(timer);
    }
  }

  async function transaction(mode, operation, { includeRecovery = false } = {}) {
    try {
      const database = await open();
      const stores = [WORKSPACE_STORE_NAME];
      if (includeRecovery && database.objectStoreNames.contains(RECOVERY_JOURNAL_STORE_NAME)) {
        stores.push(RECOVERY_JOURNAL_STORE_NAME);
      }
      const tx = database.transaction(stores, mode);
      const store = tx.objectStore(WORKSPACE_STORE_NAME);
      const result = await operation(store, tx);
      await transactionDone(tx);
      return result;
    } catch (error) {
      throw mapStorageFailure(error);
    }
  }

  return Object.freeze({
    kind: "indexeddb",
    async list() {
      return transaction("readonly", (store) => requestResult(store.getAll()));
    },
    async get(id) {
      return transaction("readonly", (store) => requestResult(store.get(id)));
    },
    async put(value, { replacement, ...options } = {}) {
      return transaction("readwrite", async (store, tx) => {
        assertWrite(await requestResult(store.get(value.workspace_id)), options);
        if (replacement) {
          const current = await requestResult(store.get(replacement.value.workspace_id));
          assertWrite(current, replacement);
          try {
            const updates = [store.put(structuredClone(replacement.value)), store.put(structuredClone(value))];
            await Promise.all(updates.map(requestResult));
          } catch (error) {
            try { tx.abort(); } catch { /* IndexedDB may already have aborted. */ }
            throw error;
          }
        } else {
          await requestResult(store.put(structuredClone(value)));
        }
        return structuredClone(value);
      });
    },
    async delete(id, { expectedRevision = null } = {}) {
      return transaction("readwrite", async (store, tx) => {
        const current = await requestResult(store.get(id));
        if (!current) return false;
        if (expectedRevision !== null && currentRevision(current) !== expectedRevision) {
          tx.abort();
          throw storageError("WRITE_CONFLICT", "Workspace changed in another browser context.");
        }
        await requestResult(store.delete(id));
        if (tx.objectStoreNames.contains(RECOVERY_JOURNAL_STORE_NAME)) {
          await requestResult(tx.objectStore(RECOVERY_JOURNAL_STORE_NAME).delete(id));
        }
        return true;
      }, { includeRecovery: true });
    },
    async clear() {
      return transaction("readwrite", async (store) => {
        await requestResult(store.clear());
        return true;
      });
    },
    close() {
      connection?.close();
      connection = undefined;
    },
  });
}

export function createMemoryWorkspaceBackend(initial = []) {
  const values = new Map(initial.map((value) => [value.workspace_id, structuredClone(value)]));
  return Object.freeze({
    kind: "memory",
    async list() { return [...values.values()].map((value) => structuredClone(value)); },
    async get(id) { return values.has(id) ? structuredClone(values.get(id)) : undefined; },
    async put(value, { replacement, ...options } = {}) {
      assertWrite(values.get(value.workspace_id), options);
      const saved = structuredClone(value);
      if (replacement) {
        assertWrite(values.get(replacement.value.workspace_id), replacement);
        values.set(replacement.value.workspace_id, structuredClone(replacement.value));
      }
      values.set(value.workspace_id, saved);
      return structuredClone(saved);
    },
    async delete(id, { expectedRevision = null } = {}) {
      const current = values.get(id);
      if (!current) return false;
      if (expectedRevision !== null && currentRevision(current) !== expectedRevision) {
        throw storageError("WRITE_CONFLICT", "Workspace changed in another browser context.");
      }
      return values.delete(id);
    },
    async clear() { values.clear(); return true; },
    close() {},
  });
}

export function createWorkspaceRepository({ backend, cryptoImpl } = {}) {
  if (!backend) throw new TypeError("Workspace repository requires a storage backend.");
  async function verifyReplacement(workspace, expectedRevision) {
    if (!Number.isInteger(expectedRevision) || expectedRevision < 1) {
      throw storageError("EXPECTED_REVISION_REQUIRED", "Safe replacement requires the previously read repository revision.");
    }
    const verified = await verifyWorkspace(workspace, { cryptoImpl });
    if (verified.repository_revision !== expectedRevision + 1) {
      throw storageError("INVALID_REVISION_INCREMENT", "Workspace replacement must increment repository revision exactly once.");
    }
    return verified;
  }
  return Object.freeze({
    backendKind: backend.kind || "custom",
    async list({ includeArchived = false } = {}) {
      const values = await backend.list();
      const inspected = await Promise.all(values.map(async (item) => {
        try {
          const verified = await migrateWorkspace(item, { cryptoImpl });
          return { verified, integrity_status: "verified" };
        } catch (error) {
          return {
            verified: null,
            integrity_status: "corrupt",
            workspace_id: typeof item?.workspace_id === "string" ? item.workspace_id : "",
            error_code: String(error?.code || "WORKSPACE_INTEGRITY_FAILED"),
          };
        }
      }));
      return inspected
        .filter((entry) => entry.verified ? (includeArchived || !entry.verified.metadata?.archived_at) : true)
        .sort((a, b) => compareWorkspaceDates(b.verified?.metadata?.updated_at, a.verified?.metadata?.updated_at))
        .map((entry) => entry.verified ? {
          workspace_id: entry.verified.workspace_id,
          repository_revision: entry.verified.repository_revision,
          metadata: structuredClone(entry.verified.metadata),
          analysis_identity: structuredClone(entry.verified.analysis_identity),
          head_revision_id: entry.verified.head_revision_id,
          dirty: Boolean(entry.verified.working_draft?.dirty),
          integrity_status: entry.integrity_status,
        } : {
          workspace_id: entry.workspace_id,
          integrity_status: entry.integrity_status,
          error_code: entry.error_code,
        });
    },
    // Read-only: every stored record exactly as saved, damaged or older ones
    // included, so an export can carry what the checked list() leaves out.
    async listRecords() {
      return backend.list();
    },
    async get(id) {
      const value = await backend.get(id);
      return value ? migrateWorkspace(value, { cryptoImpl }) : undefined;
    },
    async create(workspace, { replacement } = {}) {
      const verified = await verifyWorkspace(workspace, { cryptoImpl });
      if (replacement) {
        const { expectedRevision, workspace: source } = replacement;
        const value = await verifyReplacement(source, expectedRevision);
        return backend.put(verified, { createOnly: true, replacement: { value, expectedRevision } });
      }
      return backend.put(verified, { createOnly: true });
    },
    async replace(workspace, { expectedRevision } = {}) {
      const verified = await verifyReplacement(workspace, expectedRevision);
      return backend.put(verified, { expectedRevision });
    },
    async remove(id, { expectedRevision } = {}) {
      return backend.delete(id, { expectedRevision });
    },
    async clear() {
      if (typeof backend.clear !== "function") {
        throw storageError("CLEAR_UNSUPPORTED", "Workspace storage cannot be reset safely.");
      }
      return backend.clear();
    },
    close() { backend.close?.(); },
  });
}

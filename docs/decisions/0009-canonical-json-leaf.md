# ADR-0009 — Share Canonical JSON Through a Leaf Module (`src/core/canonical-json.js`)

- **Status:** Accepted
- **Date:** 2026-11-29 (retrospective record; not the original decision date)
- **Decision owners:** Existing implementation; individual ownership is not established by this record
- **Related work:** `src/core/canonical-json.js`, `src/core/workspace-contract.js`, `src/core/review-ledger.js`. Git history: `87886cc`.

## Context

Workspace integrity and the review ledger both need stable serialization, SHA-256, and contract errors. Git commit `87886cc` explicitly records breaking the workspace-contract import cycle with a shared canonical-json leaf and lazy ledger imports.

## Decision

Keep `canonicalStringify`, `sha256`, and `WorkspaceContractError` in `src/core/canonical-json.js`. Both `src/core/workspace-contract.js` and `src/core/review-ledger.js` import these primitives directly; workspace-contract also re-exports them. Serialization sorts object keys, preserves array order, and rejects cycles. Hashing requires Web Crypto SHA-256 and fails explicitly when unavailable.

## Consequences

Integrity consumers share one serialization and error implementation without routing these primitives through workspace-contract. Changes to serialization affect integrity inputs across consumers and therefore require compatibility care.


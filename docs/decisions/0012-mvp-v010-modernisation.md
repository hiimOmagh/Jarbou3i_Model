# ADR-0012 — MVP v0.1.0 Modernisation, SemVer Reset, and Cycle Elimination

- **Status:** Accepted
- **Date:** 2026-12-06
- **Decision owners:** Product owner (`v11` prototype validation, `a79`, `a92`, `a98`)
- **Related work:** Feature `f1` (`Modernise and Refactor the codebase`), Prototype `v11`, Four-Expert Council Audit

## Context

After seven prototype revisions (`v1`–`v11`) and an independent four-expert council audit (Product & MVP Strategy, Transit UX & Accessibility, AI Reliability & Epistemic Integrity, and Principal Architecture & SDLC), the owner validated prototype `v11` and approved the `0.1.0` scope (`a98`).

## Decisions

1. **Product Version Epoch Reset (`0.1.0`):**
   - Retire experimental `2.1.0-alpha.58` prerelease numbering and reset the declared product version to SemVer `0.1.0` (`package.json`, `package-lock.json`, `index.html`, `manifest.webmanifest`, `README.md`, `CHANGELOG.md`, `docs/VERSIONING.md`, `docs/capability-authority-map.md`, `docs/product-ui-execution-plan.md`, `docs/operations/release-process.md`, `docs/export-contract.md`).
   - Keep already-pushed historical tags (`v2.1.0-alpha.45`–`v2.1.0-alpha.58`) immutable as historical records; resolve the active release epoch via `package.json` on `main` or `git describe --tags --first-parent --match "v0.*" main` since `0.1.0` intentionally restarts below `2.1.0-alpha.*`.
   - Keep GitFlow (`feature/*` -> `develop`, `release/X.Y.Z` -> `main`, annotated tags `vX.Y.Z` on `main` only).
2. **Preserve Compatibility Namespaces:**
   - Human-facing titles use **Strategic** and **Biopolitics** cleanly, while internal machine contracts (`strategic-analysis-v1` `1.1.0`, `biopolitical-training-map-v2` `2.1.0`, local workspace `format_version: 3`, `jarbou3i-workspace-bundle@1`, review/resolution ledgers, and recovery journal) stay frozen so existing saved workspaces remain readable.
3. **Eliminate Last Architecture Cycle (`resolution-ledger.js`):**
   - Extract `createResolutionLedger`, `verifyResolutionLedger`, `canonicalDiff`, and ledger format constants into `src/core/resolution-ledger.js` (depending only on `src/core/canonical-json.js`), removing the `workspace-contract.js <-> resolution-transaction.js` SCC from `tests/dependency-boundaries-check.mjs` (`0` module cycles across `src/`).
4. **Epistemic Integrity & Conceptual Mode:**
   - First-visit landing prioritizes Phase 1 setup + Topic Starters and worked examples (`first-ride` + `guided-flow`).
   - Analyses generated under Conceptual draft mode (`evidenceAccess = "none"`) with non-empty placeholder unsourced evidence and intact structure display a calm **Conceptual draft — no external sources** verdict (`tone: "warn"`) in AR/EN/FR (both overview and exported HTML reports) instead of red structural-failure messaging, while keeping Verified publication gated until real sources are verified by a human.
   - AI repair proposals remain unverified candidate updates until explicit human review and approval.

## Consequences

- Existing saved workspaces and exports upgrade cleanly without data loss.
- The module dependency graph reaches zero cycles (`test:dependencies` passes without any cycle allowlist).
- Remaining multi-file UI strangler simplifications from `v11` (progressive decommissioning of legacy overlays and command-palette clutter) continue incrementally in bounded slices on `develop` without breaking CI contracts.

# Product & Prototype Validation Decisions (Feature `f1`, `v11` / `0.1.0`)

This record captures the owner-validated decisions from prototype `v11`, the 4-Expert Council audit, and owner asks `a43`, `a79`, `a92`, and `a98`:

1. **Versioning & GitFlow (`a79`, `rev 6`, `a98`):**
   - Product SemVer resets cleanly to `0.1.0` under Keep a Changelog (`CHANGELOG.md` `## [Unreleased]`), GitFlow (feature branches target develop and release branches target main), and Conventional Commits.
   - Analytical models use conventional human-facing names (**Strategic** & **Biopolitics**) while frozen internal schema & storage compatibility contracts (`strategic-analysis-v1` `1.1.0`, `biopolitical-training-map-v2` `2.1.0`, IndexedDB `format_version: 3`, `jarbou3i-workspace-bundle@1`, review/resolution ledgers, and recovery journal) remain invariant.
2. **First-Visit Experience (`a92`, `v11`):**
   - Brand-new visitors land on Phase 1 (`1. Ask`) with 1-click **Topic Starters** and an immediate `"Or explore a finished example first"` path, avoiding dropping newcomers straight into an expert-dense inspection ledger.
3. **MVP Streamlining & Epistemic Gate (`v11`, `a98`):**
   - Rebuild the production UI around the streamlined 3-step analyst flow (`1. Ask -> 2. Explore -> 3. Export`), cutting the competing 4-step rail, First-Ride overlay, command palette, and workspace/revision/editor modals from the MVP analyst chrome.
   - Keep `At-a-Glance` thesis summary, tolerant JSON/truncation recovery with continue prompt, non-auto-verifying 1-pass repair proposals, explicit *"Keep as unsourced claim"* safe exit, calm Conceptual Analysis (`SOURCE_MODE=none`) verdict without red blockers, and human review sign-off for Verified publication.
   - Verified export requires at least one source link verified by a human. This deliberately tightens prototype `v11`, which allowed sign-off with every source kept as an unsourced claim.
4. **Architecture & Decomposition (`ADR-0011`, `ADR-0012`):**
   - Eliminate the final `src/core/workspace-contract.js <-> src/core/resolution-transaction.js` cycle via `src/core/resolution-ledger.js` (`0` SCCs across `src/`).
   - Decompose the 10.9k-line `src/app.js` monolith into focused ES modules (`src/features/*`, `src/core/*`) and migrate all overlays to native `<dialog>` + `inert`.

5. **Integration and saved work (`d107`):**
   - land the v11 workbench on the core delivered by #202 on develop. Keep the existing workspace database and bundle format available through startup restore, autosave, and the Ask import field.

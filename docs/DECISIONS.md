# Product & Prototype Validation Decisions (Feature `f1`, `v11` / `0.1.0`)

This record captures the owner-validated decisions from prototype `v11`, the 4-Expert Council audit, and asks `a79`, `a92`, and `a98`:

1. **Versioning & GitFlow (`a79`, `rev 6`, `a98`):**
   - Product SemVer resets cleanly to `0.1.0` under Keep a Changelog (`CHANGELOG.md` `## [Unreleased]`), GitFlow (`feature/*` -> `develop`, `release/*` -> `main`, annotated tags `vX.Y.Z` on `main` only), and Conventional Commits.
   - Analytical models use conventional names (**Strategic** & **Biopolitics**) in human-facing titles while frozen internal schema & storage compatibility contracts (`strategic-analysis-v1` `1.1.0`, `biopolitical-training-map-v2` `2.1.0`, IndexedDB `format_version: 3`, `jarbou3i-workspace-bundle@1`) remain invariant.
2. **First-Visit Experience (`a92`, `v11`):**
   - Brand-new visitors land on Setup / Phase 1 with Topic Starters and an immediate worked-example path (`#firstRide` + `#flowExamples`), avoiding dropping newcomers straight into an expert-dense inspection ledger.
3. **MVP Streamlining & Epistemic Gate (`v11`, `a98`):**
   - Target simplified 3-step analyst flow (`Ask -> Explore -> Export`), keeping `At-a-Glance` thesis summary, tolerant JSON/truncation recovery, non-auto-verifying 1-pass repair proposals, explicit *"keep as unsourced claim"* safe exit, and calm Conceptual Draft (`SOURCE_MODE=none`) verdict without relaxing the human sign-off requirement for Verified publication.
4. **Architecture & Decomposition (`ADR-0011`, `ADR-0012`):**
   - Break the final `src/core/workspace-contract.js <-> src/core/resolution-transaction.js` cycle via `src/core/resolution-ledger.js` (`0` SCCs across `src/`), and continue strangler UI simplification incrementally while preserving `test:ci:no-browser` and `test:ci:browser` parity.

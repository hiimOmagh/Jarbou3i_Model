# ADR-0012 — MVP v0.1.0 Modernisation, SemVer Reset, and 3-Step Workbench Rebuild

- **Status:** Accepted
- **Date:** 2026-12-06
- **Decision owners:** Product owner (`v11` prototype validation, `a43`, `a79`, `a92`, `a98`)
- **Related work:** Feature `f1` (`Modernise and Refactor the codebase`), Prototype `v11`, Four-Expert Council Audit

## Context

After prototype iterations `v1`–`v11` and an independent four-expert council audit (Product & MVP Strategy, Transit UX & Accessibility, AI Reliability & Epistemic Integrity, and Principal Architecture & SDLC), the owner validated prototype `v11` and explicitly approved cutting legacy MVP clutter (`a98`) to rebuild the production workbench cleanly on SemVer `0.1.0`.

## Decisions

1. **Product Version Epoch Reset (`0.1.0`):**
   - Retire experimental `2.1.0-alpha.58` prerelease numbering and reset the declared product version to SemVer `0.1.0` (`package.json`, `package-lock.json`, `index.html`, `README.md`, `docs/VERSIONING.md`, `docs/capability-authority-map.md`, `docs/product-ui-execution-plan.md`, `CHANGELOG.md`).
   - Keep already-pushed historical tags (`v2.1.0-alpha.45`–`v2.1.0-alpha.58`) immutable as historical records; resolve the active release epoch via `package.json` on `main` or `git describe --tags --first-parent --match "v0.*" main` since `0.1.0` intentionally restarts below `2.1.0-alpha.*`.
   - Keep GitFlow (`feature/*` -> `develop`, `release/X.Y.Z` -> `main`, annotated tags `vX.Y.Z` on `main` only).
2. **Preserve Compatibility Namespaces:**
   - Human-facing titles use **Strategic** and **Biopolitics** cleanly, while internal machine contracts (`strategic-analysis-v1` `1.1.0`, `biopolitical-training-map-v2` `2.1.0`, local workspace `format_version: 3`, `jarbou3i-workspace-bundle@1`, review/resolution ledgers, and recovery journal) stay frozen so existing saved data and core libraries remain valid.
   - Add `jarbou3i-workbench-analysis@1` for compact analysis exports. Workspaces store compact analyses under this contract, and re-imported evidence starts unverified.
3. **Eliminate Last Architecture Cycle (`resolution-ledger.js`):**
   - Extract `createResolutionLedger`, `verifyResolutionLedger`, `canonicalDiff`, and ledger format constants into `src/core/resolution-ledger.js` (depending only on `src/core/canonical-json.js`), removing the `workspace-contract.js <-> resolution-transaction.js` SCC (`0` module cycles across `src/`).
4. **Rebuild Production UI Around `v11` (`Ask -> Explore -> Export`) & Decompose `src/app.js`:**
   - Replace the 10,911-line `src/app.js` monolith and 6 `.j-modal-back` overlays with focused native ES modules (`src/features/phase-ask.js`, `src/features/phase-explore.js`, `src/features/phase-export.js`, `src/features/mvp-dialogs.js`, `src/features/svg-connections.js`, `src/features/topic-starters.js`, `src/core/mvp-parser.js`, `src/core/mvp-prompts.js`, `src/core/mvp-gate.js`, `src/core/mvp-export.js`) using native `<dialog>` + `inert`.
   - Maintain full AR (default RTL), EN, and FR parity, Light (Daylight) and Dark (Midnight Enamel) themes, WCAG 2.2 AA contrast & 44px targets, and restrictive CSP. Factory card a304 approves a production exception for redacted Sentry browser errors.
   - Remove the case promotion, paired full workspace/dossier backup, and storage-health interfaces. The workspace bundle replaces the paired backup in the workbench.
5. **Epistemic Integrity & Conceptual Mode:**
   - First-visit landing presents Topic Starters and an immediate `"Or explore a finished example first"` CTA.
   - Conceptual draft mode (`evidenceAccess = "none"` with 0 sources) displays a calm neutral status instead of red blockers while keeping Verified publication gated until real sources are verified by a human.
   - Verified export requires at least one source link verified by a human. This deliberately tightens prototype `v11`, which allowed sign-off with every source kept as an unsourced claim.
   - Saved work remains available through the existing workspace database and bundle contract. The v11 UI restores the last workspace and saves human review locally (decision d107).
   - Re-importing `jarbou3i-workbench-analysis@1` from JSON starts with all evidence unverified. Bundle import resets verified and waived sources to unverified, preserves disputes, and clears sign-off and missing-source waivers so approval requires a new review on this device.
   - Unlike the `v11` prototype, a reference to a missing source blocks Verified export. In the Evidence tab, choose *“Keep as unsourced claim”* for that source ID to keep the claim in the draft and save the decision. The choice never clears the gate in any format. Claims without a required source block Verified export, and so does a compact or incomplete file with no readable claim.
   - Any other broken internal reference (a link, population, actor, or record ID that resolves to nothing, an empty link end, or a duplicated ID) also blocks Verified export and cannot be waived (R15). `computeGate` recalculates this from the imported document on every call, reusing the Strategic and Biopolitical reference validators that the rebuild had disconnected. Full-format files cannot use *“Keep as unsourced claim”*: their canonical JSON is exported as imported and cannot record the choice.
   - `src/core/provenance.js` stays disconnected. Human source verification replaces its source-status checks. Two of its safeguards have no replacement and need a separate decision: whether a source type fits its claim, and high confidence without direct evidence.
   - Limits: compact and incomplete files cannot mark a hypothesis, so every claim there needs a source for Verified export. Strategic full-format records have no source field, so an unsupported one cannot be detected. Links between records carry no source field.
   - Targeted 1-pass AI repair proposals attach `proposedUrl` only and never auto-verify; *"Keep as unsourced claim"* keeps the draft available without unlocking Verified export.

## Consequences

- `src/` dependency graph has zero cycles (`0` SCCs).
- The production app follows the owner-validated `v11` flow with the stricter Verified export gate and native `<dialog>` + `inert`.
- Core `src/core/*`, schema, parser, storage, archive, dossier, and ledger modules remain intact and verified by `test:ci:no-browser`.

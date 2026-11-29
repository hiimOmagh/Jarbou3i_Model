# ADR-0008 — Preserve Canonical JSON in Reports (`src/biopolitical-report.js`)

- **Status:** Accepted
- **Date:** 2026-11-29 (retrospective record; not the original decision date)
- **Decision owners:** Existing implementation; individual ownership is not established by this record
- **Related work:** `README.md`, `docs/export-contract.md`, `src/biopolitical-report.js`, `src/app.js`.

## Context

Readable exports must retain analytical fields that a report layout may not display. `docs/export-contract.md` already defines JSON as the authoritative lossless transport and HTML as a readable projection with the same machine payload.

## Decision

Keep canonical JSON downloads and embed the normalized analysis in exported HTML. The Biopolitical renderer in `src/biopolitical-report.js` serializes the analysis into an `application/json` payload and escapes `<` to prevent script termination. Strategic exports retain their own lens identity and renderer, as required by `docs/export-contract.md`.

## Consequences

Readers can inspect a report while retaining its machine-readable record for verification and re-import. Rendered prose alone is insufficient to establish export completeness; payload equivalence remains part of the export contract.


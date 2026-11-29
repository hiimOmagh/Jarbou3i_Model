# ADR-0007 — Compile AI Interchange Locally (`src/ai-interchange.js`)

- **Status:** Accepted
- **Date:** 2026-11-29 (retrospective record; not the original decision date)
- **Decision owners:** Existing implementation; individual ownership is not established by this record
- **Related work:** `README.md`, `docs/ai-interchange-contract-v1.md`, `src/ai-interchange.js`. Git history: `13e065e` introduced the AI interchange contract and recoverable draft compiler.

## Context

External assistants vary in output shape, source access, and response limits. The existing README describes a browser workbench that generates prompts for an external assistant and recovers its JSON answers. `docs/ai-interchange-contract-v1.md` explicitly separates generation from the database contract and publication certification.

## Decision

Use the existing `jarbou3i-ai-interchange/1` generation interface and browser compiler in `src/ai-interchange.js`. The browser owns deterministic metadata, IDs, recovery, and canonical validation. Compilation does not research, manufacture evidence, or accept model-declared verification as authority. Incomplete generated content follows the documented completion workflow; canonical promotion remains fail-closed.

## Consequences

Recovery can preserve useful analytical content without certifying it for publication. External generation and canonical storage can have different shapes, so changes must preserve the explicit compilation boundary.


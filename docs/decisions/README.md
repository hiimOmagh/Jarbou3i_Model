# Architecture Decision Records

ADRs record durable product and architecture boundaries. An ADR may be
superseded, but its history is not rewritten.

| ADR | Status | Decision |
|---|---|---|
| [ADR-0001](0001-benchmark-before-runtime-ui-migration.md) | Accepted | Benchmark before runtime UI migration and preserve canonical authorities |
| [ADR-0002](0002-select-case-file-and-waive-gate0.md) | Accepted | Select UX-0 concept B (case file), waive the Gate 0 benchmark, authorize UIX-1 and UIX-2 |
| [ADR-0003](0003-self-hosted-typeface.md) | Accepted | One self-hosted typeface, Readex Pro, for Arabic and Latin |
| [ADR-0004](0004-research-dossier-store.md) | Accepted | The research dossier lives in its own database, beside the workspaces |
| [ADR-0005](0005-sources-in-the-dossier-record.md) | Accepted | Sources and excerpts live in the dossier record, format 2 |
| [ADR-0006](0006-promotion-through-resolution.md) | Accepted | An excerpt becomes evidence only through a committed resolution |
| [ADR-0007](0007-ai-interchange-boundary.md) | Accepted | Compile AI interchange locally |
| [ADR-0008](0008-lossless-report-payload.md) | Accepted | Embed the normalized analysis JSON in reports |
| [ADR-0009](0009-canonical-json-leaf.md) | Accepted | Share canonical JSON through a leaf module |
| [ADR-0010](0010-case-archive.md) | Proposed | A unified case archive preserves separate authorities |
| [ADR-0011](0011-dependency-migration-gate.md) | Proposed | Bound dependency migration with an executable baseline |
| [ADR-0012](0012-mvp-v010-modernisation.md) | Accepted | Reset product SemVer to 0.1.0, break workspace/resolution cycle, and align conceptual-mode gate |

`Proposed` means the decision is part of an unmerged implementation package.
After the package is accepted, the status becomes `Accepted` in a dedicated
documentation change or as part of the merge candidate.

# Export Contract

## v0.1.0 workbench

- **Canonical JSON** preserves the original imported payload when the Strategic or Biopolitics canonical schema validates it.
- **Workbench JSON** uses the `jarbou3i-workbench-analysis` artifact at version 1 for the compact v11 shape. The Ask import field accepts both JSON forms, and evidence starts unverified when imported as analysis JSON.
- **Workspace bundle** uses `jarbou3i-workspace-bundle@1` for portable backups of the analysis, evidence details, notes, and workspace history. Paste the downloaded bundle into the Ask import field to restore it. Evidence verification and sign-off reset on import.
- **HTML reports** embed the same analysis JSON under `#canonical-analysis` and use the analysis language and direction. Evidence links accept HTTP and HTTPS. Verified reports require at least one source with a human-verified link, settled evidence and notes, resolvable claim references, and a human sign-off.

## Legacy report renderers

Every HTML report carries app and lens metadata, and every analysis can also be downloaded as lossless JSON. `app-version` is the product version from `package.json` (for example `0.1.0`). The imported analysis language—not the current interface language—sets the report root language and direction.

```html
<meta name="app-version" content="{product version}">
<meta name="analysis-lens" content="strategic|biopolitical">
<main data-analysis-lens="strategic|biopolitical"
      data-app-version="{product version}">
<section data-export-contract-lens="strategic|biopolitical">
<script type="application/json" id="canonical-analysis">…</script>
```

Arabic analyses use `lang="ar" dir="rtl"`; English and French analyses use `dir="ltr"`. Machine contract values remain locale-independent.

Every report footer (`footer[data-report-provenance]`, built by `provenanceHtml` in `src/report-theme.js`) opens with one `p[data-report-note]` in the report’s language, explaining that the report helps examine a question using the analyst’s inputs, is neither a verdict nor proof, and does not predict what will happen. It is plain text: no script is added, and the report’s Content-Security-Policy meta is unchanged.

## Biopolitical report

```html
<meta name="analysis-contract" content="biopolitical-training-map-v2">
<meta name="schema-version" content="2.1.0">
<main data-analysis-contract="biopolitical-training-map-v2"
      data-schema-version="2.1.0">
```

The human report includes all nine pillars, calibrated conclusion, localized 18-item audit, migration and publication blockers, and a complete canonical-contract appendix. The embedded JSON payload is semantically identical to the imported normalized analysis; `<` characters are JSON-escaped to prevent script termination.

The JSON download is the authoritative lossless transport for verification, re-import, and archival. The HTML view is a readable projection plus the same machine payload.

## Strategic report

Strategic export preserves its own report title and six-layer chain. It must not be emitted through the Biopolitical renderer. Its HTML also embeds the normalized Strategic analysis payload and offers a JSON download.

## Browser proof

- `tests/export-contract.spec.js` covers export and sign-off in all three languages, local restore, example replacement, and legacy workspace bundle portability.
- `tests/export-completeness.spec.js`: sentinel coverage across previously omitted high-value fields and JSON equivalence.

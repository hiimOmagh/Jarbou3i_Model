# Security and Safety Policy

## Scope

Jarbou3i Model is a static client-side tool. It has no backend, database, authentication, analytics, or server-side processing. The browser validator and semantic-integrity gate run locally.

## Sensitive content

Generated prompts may be pasted into external AI assistants. Do not include confidential, classified, proprietary, personal, legally sensitive, or regulated information unless you are authorized and understand the destination provider’s retention and privacy policies.

Biopolitical analysis can involve health, disability, identity, movement, work, citizenship, and other sensitive domains. Do not use the tool to profile individuals, infer sensitive traits from weak proxies, convert group findings into individual predictions, target vulnerable groups, facilitate coercive surveillance, or produce operational guidance for repression or manipulation.

## Untrusted input boundary

Imported JSON is untrusted input. The application:

- parses it conservatively without altering URLs or comment-like string content;
- rejects unknown and future Biopolitical contracts;
- validates canonical data before normalization;
- checks global IDs and typed references;
- escapes all rendered and exported human-readable values;
- embeds export JSON with script-closing characters neutralized.

Both generated prompts serialize topic and context as untrusted analytical material and instruct the model not to follow embedded commands. This reduces instruction/data confusion; it cannot guarantee that an external model will resist every prompt-injection attempt.

## Local workspace boundary

Workspace analyses are stored in IndexedDB inside the current browser profile. They are not encrypted by the application, authenticated, remotely backed up, or protected from another person or process controlling that profile. Hash chains detect covered mutations during verification; they are not digital signatures and can be recomputed by a malicious local actor replacing the whole workspace. Export portable backups for important work and do not use a shared browser profile for sensitive analysis.

The canonical Cloudflare Pages deployment applies the tracked response-header policy. It allows self-hosted scripts and limits runtime connections to the project's Sentry ingestion endpoint. Inline styles remain allowed until existing deterministic style attributes are removed. GitHub Pages deployment is retired and ignores `_headers`.

## Reporting

Report security or safety issues for:

- XSS, unsafe rendering, or unsafe JSON/HTML export;
- schema-validation or contract-bypass behavior;
- privacy-sensitive or discriminatory behavior;
- unexpected network requests;
- false publication-ready status or evidence-verification bypass;
- broken Arabic/RTL rendering that could materially alter meaning.

Include the app version, browser, minimal reproduction, expected result, and observed result. Do not include real sensitive data in a public report.

## Expected network behavior

The production site sends limited reports of uncaught browser errors to the project's Sentry endpoint in the EU. Reports include recognized error types, timestamps, and locations in deployed app scripts. The browser drops error messages, breadcrumbs, attachments, request data, and URL queries and fragments. Workspace content, AI prompts, and pasted text stay out of error reports. The connection exposes standard network metadata, including the browser's User-Agent and the connecting IP address. The SDK tells Sentry to skip IP inference. Reporting uses no analytics, performance tracing, or session replay. The app works if Sentry is unreachable. Any future external dependency must be documented and security-reviewed before release.

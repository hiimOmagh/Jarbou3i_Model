# Jarbou3i Model — Strategic & Biopolitics Workbench

Version `0.2.0` is a local-first browser workbench for breaking down complex topics with your own AI assistant and visibly separating AI claims from verified evidence. It writes a focused prompt, imports messy or truncated replies locally, and keeps verified publication gated until sources are checked by a human.

- **Strategic** (`strategic-analysis-v1@1.1.0`): Interests → Actors → Tools → Narrative → Results → Feedback.
- **Biopolitics** (`biopolitical-training-map-v2@2.1.0`): an evidence-calibrated 9-station protocol tracing how institutions, classifications, and infrastructures govern human functions and distribute costs.

The interface is available in Arabic, English, and French, in light and dark
themes, on desktop, tablet, and phone.

## We have moved to a new address

Your saved work stays in your browser, tied to the website address. It will not appear on the new address, so export it first.

1. Open the old address: <bdi dir="ltr">https://hiimomagh.github.io/Jarbou3i_Model/</bdi>
2. Open Local workspaces and choose "Export workspace bundle".
3. Open the new address: <bdi dir="ltr">https://jarbou3i-model.pages.dev/</bdi>
4. In Ask, paste the contents of the downloaded bundle into the import field and select Import.

After importing, check the source links again and sign off before downloading a Verified Report.

<details dir="rtl" lang="ar"><summary>العربية</summary>

**انتقلنا إلى عنوان جديد.** يبقى عملك المحفوظ في متصفحك ومرتبطًا بعنوان الموقع. لن يظهر على العنوان الجديد، لذلك صدّره أولًا.

1. افتح العنوان القديم: <bdi dir="ltr">https://hiimomagh.github.io/Jarbou3i_Model/</bdi>
2. افتح «مساحات العمل المحلية» واختر «تصدير حزمة مساحة العمل».
3. افتح العنوان الجديد: <bdi dir="ltr">https://jarbou3i-model.pages.dev/</bdi>
4. في خطوة «اسأل»، ألصق محتوى ملف الحزمة في حقل الاستيراد ثم اختر «استيراد».

بعد الاستيراد، تحقّق من روابط المصادر مجددًا واعتمد التحليل قبل تنزيل التقرير المعتمد.

</details>

<details lang="fr"><summary>Français</summary>

**Nous avons changé d’adresse.** Votre travail enregistré reste dans votre navigateur, lié à l’adresse du site. Il n’apparaîtra pas sur la nouvelle adresse : exportez-le d’abord.

1. Ouvrez l’ancienne adresse : <bdi dir="ltr">https://hiimomagh.github.io/Jarbou3i_Model/</bdi>
2. Ouvrez « Espaces de travail locaux » et choisissez « Exporter le paquet de l’espace ».
3. Ouvrez la nouvelle adresse : <bdi dir="ltr">https://jarbou3i-model.pages.dev/</bdi>
4. À l’étape Questionner, collez le contenu du fichier de sauvegarde dans le champ d’import, puis sélectionnez Importer.

Après l’import, vérifiez de nouveau les liens des sources et validez l’analyse avant de télécharger un rapport vérifié.

</details>

## What it does

- **Prompt and import.** Builds a lens-specific prompt for any assistant, with an
  explicit source-access mode (no sources, supplied sources, or live web
  research). Imported answers are salvaged rather than rejected: format slips are
  normalized, invalid values are quarantined in the import audit, cut-off answers
  are completed with a continue prompt, and remaining gaps get an exact-path
  completion prompt. Nothing is invented. See the
  [AI interchange contract](docs/ai-interchange-contract-v1.md).
- **Results and evidence.** Results are presented as orientation, explanation,
  and full record inspection, with relationship and evidence intelligence, a
  Connections view, and a deterministic evidence review queue. See
  [Results and evidence](docs/features/results-and-evidence.md).
- **Saved cases.** Open **Cases** to search and filter analyses saved on this device. Reopen or delete a case, or export and import individual case bundles. Bundles carry the analysis, notes, and revision history between browsers.
- **Paired lenses.** Choose **Run other lens** in Explore to start from the same topic and context. After importing the second analysis, switch between Strategic and Biopolitics and preview what the other lens adds. Each case keeps its own review status.
- **Exports.** Download a readable HTML report, the original canonical JSON for schema-valid imports, or v11 Workbench JSON for compact analyses. See the [export contract](docs/export-contract.md).

Start with the [usage guide](docs/usage-guide.md) or the
[documentation index](docs/README.md).

## Workflow

1. Choose the interface language and, separately, the analysis language.
2. Choose Strategic or Biopolitical, a prompt depth, and the source-access mode.
3. Enter a topic and optional context (and your sources, if you supply them).
4. Copy the generated prompt to an AI assistant.
5. Paste the answer. If it was cut off, use the continue prompt; if parts are
   missing, use the completion prompt.
6. Import, then resolve every disclosed semantic and evidence warning before
   publication.
7. Review the full analytical record.
8. Export the HTML report and JSON.
9. In **Cases**, select **Export bundle** to back up the analysis, evidence details, and notes. Restore it with **Import bundle (.json)**, then review the evidence and sign off on the destination device.

The analysis language stored in imported JSON controls report language and direction. The interface language has its own setting.

## Biopolitical protocol

| Pillar | Analytical task |
|---|---|
| Question & context | Form a testable question; define contested terms, historical formation, law, international comparison, and uncertainty. |
| Human functions | Identify the biological, cognitive-affective, reproductive, social-relational, symbolic, or environmental function being governed. |
| Actors & populations | Keep governing actors, institutions, beneficiaries, affected populations, and power asymmetries separate. |
| Mechanisms & infrastructure | Trace law, money, ownership, labor, expertise, statistics, data, algorithms, architecture, and dependency. |
| Meaning & classification | Examine norms, regimes of truth, subject positions, classifications, errors, contestability, and looping effects. |
| Intervention & capture test | Classify protection through expropriation and assess all 13 capture criteria exactly once without presuming domination. |
| Distribution & effects | Compare benefits, burdens, consent, exit, accountability, outcome character, inequality, five capture levels, scale, and time. |
| Evidence & explanations | Distinguish epistemic types, record study-design and verification metadata, and assess all nine explanation families exactly once. |
| Agency & alternatives | Include resistance, counter-conduct, institutional adaptation, lower-harm alternatives, and calibrated judgment. |

An 18-point self-audit covers intent attribution, institutional claims, mechanism
quality, history, political economy, inequality, agency, source verification,
uncertainty, benefits and costs, alternatives, stigmatization risk, and
falsifiers.

## Contract identities

| State | Schema | Contract | Publication status |
|---|---|---|---|
| Canonical analysis | `2.1.0` | `biopolitical-training-map-v2` | Eligible only after semantic and evidence-verification gates pass |
| Migrated legacy draft | `1.0.0` | `biopolitical-migrated-draft-v1` | Always blocked until completed as a canonical analysis |
| Reviewable generated draft | `1.0.0` | `biopolitical-generated-draft-v1` | Always blocked until canonical completion and review |
| Strategic analysis | `1.1.0` | Strategic schema | Blocked while contract gaps remain |

Imported `analysis_lens`, contract, schema version, and status are
authoritative. Unknown or future versions are rejected. Canonical Biopolitical
input is validated against the generated browser validator, then checked for
global ID uniqueness, typed references, exact 13/9/5 coverage, evidence
traceability, placeholder misuse, and self-audit contradictions. Analyses with
unresolved evidence or audit concerns can be imported for review with visible
warnings, and those warnings keep publication blocked. Non-verified malformed
source URLs are cleared and contradictory verification self-audits are
corrected to `concern`; verified evidence with malformed provenance remains a
hard error.

Legacy six-array Biopolitical JSON is kept as a disclosed migrated draft. The
adapter preserves recoverable records, does not invent governing actors or
intervention modalities, and never stamps partial data as canonical v2.1.

## Evidence and publication discipline

Evidence records separate structural completeness from verification. A source
carries a title, locator or URL, date, population, measurement and design
limitations, claim/source fit, conflicts, missing-data and selection effects,
uncertainty, counter-evidence, and verification state as applicable.

The readiness score is diagnostic and cannot make a report publishable.
Publication also requires:

- the canonical `2.1.0` contract;
- successful schema and semantic-integrity validation;
- every source verified, traceable, and free of placeholders;
- every relevant explanation assessed;
- no unresolved self-audit concern.

The bundled samples use deliberately unverified placeholder sources, so they
correctly show "not publication-ready".

## Safety boundary

Generated prompts treat the topic and context as untrusted analytical material.
They prohibit fabricated sources and operational guidance for repression, mass
manipulation, discriminatory profiling, eugenics, forced medical intervention,
vulnerable-group targeting, covert behavioral control, population punishment,
and coercive surveillance. They also prohibit weak-proxy inference of sensitive
traits, group-to-individual prediction, dehumanization, harassment, and
collective punishment.

The tool structures analysis; it does not establish truth. Verify sources, law,
statistics, causal claims, and ethical judgments independently.

## Local use and testing

```bash
npm ci
npm run dev
```

Open `http://127.0.0.1:4173`.

```bash
npm run test:ci:no-browser
npx playwright install --with-deps
npm run test:browser
```

`npm test` runs the complete CI contract. Browser coverage spans Chromium,
Firefox, WebKit, and mobile Chrome, with accessibility scanning, both lenses,
Arabic/English/French exports, RTL and mobile layout, strict imports, and
lossless HTML/JSON export. The local matrix uses four Playwright workers; on a
constrained machine set `PLAYWRIGHT_WORKERS=2`. See
[Continuous integration](docs/operations/ci.md) for the CI topology and test
budgets.

## Repository layout

```text
index.html, manifest.webmanifest, _headers   Static entry point and hosting headers
src/                  Application modules (see docs/architecture.md)
schema/               JSON Schemas for analyses, drafts, workspaces, interchange
fixtures/             Sample analyses in Arabic, English, and French
assets/               Icons and images
tests/                Node checks (*.mjs) and Playwright specs (*.spec.js)
scripts/              Dev server, Playwright runner, Pages build, generators, Gate 0 tools
docs/                 Product, contract, and operations documentation
```

## Deployment and privacy

The app is static: no backend, account, or tracking. Analyses and workspaces stay
in the browser (IndexedDB) and are not encrypted. Material you send to an
external AI assistant is governed by that provider's terms; do not submit
sensitive material without authorization. Release and hosting requirements are
in [Deployment and release operations](docs/operations/deployment.md).

Contributions: see [CONTRIBUTING.md](CONTRIBUTING.md). Security reports: see
[SECURITY.md](SECURITY.md). Release history: see [CHANGELOG.md](CHANGELOG.md).

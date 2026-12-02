import assert from "node:assert/strict";
import fs from "node:fs/promises";
import { spawnSync } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  canonicalStringify,
  createWorkspace,
  createWorkspaceBundle,
  sha256,
} from "../src/core/workspace-contract.js";
import {
  createMemoryWorkspaceBackend,
  createWorkspaceRepository,
} from "../src/core/workspace-storage.js";
import {
  addExcerpt,
  addPromotion,
  addSource,
  checkExcerpt,
  createDossier,
  createDossierRepository,
  createMemoryDossierBackend,
  linkAnalysis,
} from "../src/core/research-dossier.js";

const moduleUrl = new URL("../src/core/paired-backup.js", import.meta.url);
const pairedBackup = await import(process.env.PAIRED_BACKUP_MODULE || moduleUrl.href);
const {
  PairedBackupError,
  collectRequiredWorkspaceIds,
  exportPairedBackup,
  preflightPairedExport,
} = pairedBackup;

globalThis.window = globalThis;
for (const file of [
  "biopolitics-schema-validator.js",
  "strategic-schema-validator.js",
  "biopolitics-sample-i18n.js",
  "core/provenance.js",
  "biopolitics.js",
  "biopolitics-integrity.js",
]) {
  await import(`../src/${file}`);
}
const { validateStrategicAnalysis } = await import("../src/strategic-integrity.js");

const clock = () => "2026-12-01T12:00:00.000Z";
let seq = 0;
const idFactory = (prefix) => `${prefix}_00000000-0000-4000-8000-${String(++seq).padStart(12, "0")}`;
const validatePayload = (payload, identity) => {
  const result = identity.lens_id === "strategic"
    ? validateStrategicAnalysis(payload)
    : globalThis.Jarbou3iBiopoliticsIntegrity.validateImport(payload);
  return { valid: result.errors.length === 0 };
};

const strategicSample = JSON.parse(await fs.readFile(new URL("../fixtures/sample-analysis-en.json", import.meta.url), "utf8"));
const bioSample = JSON.parse(await fs.readFile(new URL("../fixtures/sample-analysis-bio-en.json", import.meta.url), "utf8"));

async function makeFixture() {
  const wBackend = createMemoryWorkspaceBackend();
  const dBackend = createMemoryDossierBackend();
  const workspaceRepository = createWorkspaceRepository({ backend: wBackend });
  const dossierRepository = createDossierRepository({ backend: dBackend });

  const wStrategic = await createWorkspace({
    analysis: strategicSample,
    manifest: { id: "strategic", contractId: "strategic-analysis-v1", schemaVersion: strategicSample.schema_version },
    clock,
    idFactory,
  });
  const rev2 = structuredClone(wStrategic.revisions[0]);
  rev2.revision_id = idFactory("rev");
  rev2.parent_revision_id = wStrategic.head_revision_id;
  rev2.kind = "committed_resolution";
  wStrategic.revisions.push(rev2);
  wStrategic.head_revision_id = rev2.revision_id;
  wStrategic.working_draft.base_revision_id = rev2.revision_id;
  wStrategic.working_draft.dirty = true;
  wStrategic.working_draft.canonical_payload.subject.title += " (draft)";
  wStrategic.working_draft.payload_checksum = await sha256(wStrategic.working_draft.canonical_payload);

  const wBio = await createWorkspace({
    analysis: bioSample,
    manifest: { id: "biopolitical", contractId: "biopolitical-training-map-v2", schemaVersion: bioSample.schema_version },
    clock,
    idFactory,
  });

  await workspaceRepository.create(wStrategic);
  await workspaceRepository.create(wBio);

  let dossier = await createDossier({
    framing: { question: "Who governs access?", timeframe: "2020-2026", scope_in: ["Passports"], scope_out: ["Efficacy"] },
    completion: [{ criterion_id: "c1", text: "Check primary sources", status: "open", rationale: "" }],
    clock,
    idFactory,
  });
  dossier = await linkAnalysis(dossier, {
    workspace_id: wStrategic.workspace_id,
    revision_id: wStrategic.imported_revision_id,
    payload_checksum: wStrategic.revisions[0].payload_checksum,
  }, { clock });
  dossier = await addSource(dossier, { title: "Primary Policy", url: "https://example.org/policy", send: true }, { clock, idFactory });
  dossier = await addExcerpt(dossier, dossier.sources[0].source_id, { text: "Access depends on status.", locator: "p. 4" }, { clock, idFactory });
  dossier = await checkExcerpt(dossier, dossier.excerpts[0], { status: "matches", reason: "Verified PDF" }, { clock });
  dossier = await addPromotion(
    dossier,
    dossier.excerpts[0].excerpt_id,
    { workspace_id: wBio.workspace_id, revision_id: wBio.head_revision_id, evidence_id: bioSample.evidence.items[0].id, kind: "fill" },
    { ...dossier.excerpts[0], source: dossier.sources[0] },
    { clock },
  );
  await dossierRepository.create(dossier);

  return { wBackend, dBackend, workspaceRepository, dossierRepository, wStrategic, wBio, dossier };
}

const fx = await makeFixture();
assert.deepEqual(
  collectRequiredWorkspaceIds(fx.dossier),
  [fx.wStrategic.workspace_id, fx.wBio.workspace_id].sort(),
  "must collect unique sorted workspace IDs from analyses and promotions",
);

// 1. Export preflight + full two-lens paired backup
const exportPreflight = await preflightPairedExport({
  dossierId: fx.dossier.dossier_id,
  dossierRepository: fx.dossierRepository,
  workspaceRepository: fx.workspaceRepository,
  validatePayload,
});
assert.equal(exportPreflight.ok, true);
assert.equal(exportPreflight.code, "READY");
assert.equal(exportPreflight.summary.workspacesCount, 2);
assert.equal(exportPreflight.summary.linksCount, 1);
assert.equal(exportPreflight.summary.sourcesCount, 1);
assert.equal(exportPreflight.summary.excerptsCount, 1);
assert.equal(exportPreflight.summary.promotionsCount, 1);

const exported = await exportPairedBackup({
  dossierId: fx.dossier.dossier_id,
  dossierRepository: fx.dossierRepository,
  workspaceRepository: fx.workspaceRepository,
  validatePayload,
  clock,
});
assert.equal(exported.archive.artifact, "Jarbou3iCaseArchive");
assert.equal(exported.archive.dossier.format, "jarbou3i-research-dossier");
assert.equal(exported.archive.workspaces.length, 2);
assert.ok(exported.archive.workspaces.every((b) => b.artifact === "jarbou3i-workspace-bundle"));
const { parseCaseArchive } = await import('../src/core/case-archive.js');
await parseCaseArchive(exported.archive, { validatePayload });
assert.equal(canonicalStringify(exported.archive.dossier), canonicalStringify(fx.dossier));
for (const workspace of [fx.wStrategic, fx.wBio]) {
  const member = exported.archive.workspaces.find((b) => b.workspace.workspace_id === workspace.workspace_id);
  assert.equal(canonicalStringify(member.workspace), canonicalStringify(workspace));
}

// 2. Framing-only case export
{
  const framingRepo = createDossierRepository({ backend: createMemoryDossierBackend() });
  const emptyWorkspaceRepo = createWorkspaceRepository({ backend: createMemoryWorkspaceBackend() });
  const framing = await createDossier({ framing: { question: "Framing only case" }, clock, idFactory });
  await framingRepo.create(framing);
  const framingExport = await exportPairedBackup({
    dossierId: framing.dossier_id,
    dossierRepository: framingRepo,
    workspaceRepository: emptyWorkspaceRepo,
    validatePayload,
    clock,
  });
  assert.equal(framingExport.archive.workspaces.length, 0);
}

// 3. Export preflight guards
{
  const missingFx = await makeFixture();
  await missingFx.workspaceRepository.remove(missingFx.wBio.workspace_id);
  const res = await preflightPairedExport({
    dossierId: missingFx.dossier.dossier_id,
    dossierRepository: missingFx.dossierRepository,
    workspaceRepository: missingFx.workspaceRepository,
    validatePayload,
  });
  assert.equal(res.ok, false);
  assert.equal(res.code, "PAIRED_BACKUP_INCOMPLETE");
  assert.deepEqual(res.missingWorkspaceIds, [missingFx.wBio.workspace_id]);
  await assert.rejects(
    () => exportPairedBackup({
      dossierId: missingFx.dossier.dossier_id,
      dossierRepository: missingFx.dossierRepository,
      workspaceRepository: missingFx.workspaceRepository,
      validatePayload,
    }),
    (err) => err instanceof PairedBackupError && err.code === "PAIRED_BACKUP_INCOMPLETE",
  );
}

{
  const corruptFx = await makeFixture();
  const broken = structuredClone(corruptFx.wBio);
  broken.revisions[0].canonical_payload.subject.title = "tampered";
  await corruptFx.wBackend.put(broken);
  const res = await preflightPairedExport({
    dossierId: corruptFx.dossier.dossier_id,
    dossierRepository: corruptFx.dossierRepository,
    workspaceRepository: corruptFx.workspaceRepository,
    validatePayload,
  });
  assert.equal(res.ok, false);
  assert.equal(res.code, "PAIRED_BACKUP_CORRUPT_MEMBER");
  assert.deepEqual(res.corruptWorkspaceIds, [corruptFx.wBio.workspace_id]);
}

{
  const missingCase = await preflightPairedExport({
    dossierId: "dossier_missing",
    dossierRepository: fx.dossierRepository,
    workspaceRepository: fx.workspaceRepository,
    validatePayload,
  });
  assert.equal(missingCase.ok, false);
  assert.equal(missingCase.code, "PAIRED_BACKUP_CASE_MISSING");
}

{
  // Concurrent modification during export (second read returns bumped revision)
  let dossierReads = 0;
  const racingDossierRepo = {
    async get(id) {
      dossierReads += 1;
      const d = await fx.dossierRepository.get(id);
      if (dossierReads >= 2) {
        return { ...d, revision: d.revision + 1 };
      }
      return d;
    },
  };
  await assert.rejects(
    () => exportPairedBackup({
      dossierId: fx.dossier.dossier_id,
      dossierRepository: racingDossierRepo,
      workspaceRepository: fx.workspaceRepository,
      validatePayload,
      clock,
    }),
    (err) => err instanceof PairedBackupError && err.code === "PAIRED_BACKUP_CHANGED_DURING_EXPORT",
  );
}

{
  await assert.rejects(
    () => exportPairedBackup({
      dossierId: fx.dossier.dossier_id,
      dossierRepository: fx.dossierRepository,
      workspaceRepository: fx.workspaceRepository,
      clock,
    }),
    (err) => err.code === "ARCHIVE_VALIDATOR_REQUIRED",
  );
}


// Workspace edits, deletions and read failures during the consistency reread must refuse export.
for (const change of ['edit', 'delete', 'failure']) {
  const reads = new Map();
  const racingWorkspaceRepo = {
    async get(id) {
      const n = (reads.get(id) || 0) + 1;
      reads.set(id, n);
      const workspace = await fx.workspaceRepository.get(id);
      if (n < 2) return workspace;
      if (change === 'failure') throw new Error('read unavailable');
      if (change === 'delete') return null;
      workspace.metadata.title += ' changed'; // Detect changes even without a revision bump.
      return workspace;
    },
  };
  await assert.rejects(() => exportPairedBackup({
    dossierId: fx.dossier.dossier_id, dossierRepository: fx.dossierRepository,
    workspaceRepository: racingWorkspaceRepo, validatePayload, clock,
  }), (error) => error.code === 'PAIRED_BACKUP_CHANGED_DURING_EXPORT');
}

// Schema damage with valid hashes still identifies the damaged answer.
{
  const damaged = await makeFixture();
  const workspace = structuredClone(damaged.wBio);
  workspace.working_draft.canonical_payload.pillars = null;
  workspace.working_draft.payload_checksum = await sha256(workspace.working_draft.canonical_payload);
  await damaged.wBackend.put(workspace);
  const result = await preflightPairedExport({ dossierId: damaged.dossier.dossier_id,
    dossierRepository: damaged.dossierRepository, workspaceRepository: damaged.workspaceRepository, validatePayload });
  assert.equal(result.ok, false);
  assert.deepEqual(result.corruptWorkspaceIds, [workspace.workspace_id]);
}

// References with valid case hashes but absent revision targets must fail closed.
{
  const broken = await makeFixture();
  const dossier = structuredClone(broken.dossier);
  dossier.analyses[0].revision_id = 'rev_00000000-0000-4000-8000-999999999999';
  const { checksum, ...body } = dossier;
  dossier.checksum.value = await sha256(canonicalStringify(body));
  await broken.dBackend.put(dossier);
  const result = await preflightPairedExport({ dossierId: dossier.dossier_id,
    dossierRepository: broken.dossierRepository, workspaceRepository: broken.workspaceRepository, validatePayload });
  assert.equal(result.ok, false);
  assert.equal(result.code, 'ARCHIVE_REFERENCE_TARGET_MISSING');
}

// A case edit during the workspace reread must not escape the final consistency check.
{
  const racing = await makeFixture();
  const reads = new Map();
  const workspaceRepository = {
    async get(id) {
      const n = (reads.get(id) || 0) + 1;
      reads.set(id, n);
      if (n === 2) {
        const dossier = await racing.dossierRepository.get(racing.dossier.dossier_id);
        dossier.framing.question += ' changed';
        const { checksum, ...body } = dossier;
        dossier.checksum.value = await sha256(canonicalStringify(body));
        await racing.dBackend.put(dossier);
      }
      return racing.workspaceRepository.get(id);
    },
  };
  await assert.rejects(() => exportPairedBackup({ dossierId: racing.dossier.dossier_id,
    dossierRepository: racing.dossierRepository, workspaceRepository, validatePayload, clock }),
    (error) => error.code === 'PAIRED_BACKUP_CHANGED_DURING_EXPORT');
}

// The orchestration receives read-only repositories: any accidental write throws.
await exportPairedBackup({ dossierId: fx.dossier.dossier_id,
  dossierRepository: { get: (id) => fx.dossierRepository.get(id) },
  workspaceRepository: { get: (id) => fx.workspaceRepository.get(id) }, validatePayload, clock });
console.log('Paired export check passed: complete archive, both lenses, framing only, missing/damaged answers, reference closure, concurrent change, read-only export.');

if (process.argv.includes('--mutations')) {
  const source = await fs.readFile(moduleUrl, 'utf8');
  const guards = [
    ['completeness', 'if (missingWorkspaceIds.length > 0 || corruptWorkspaceIds.length > 0) { // guard: completeness', 'if (false) { // guard: completeness'],
    ['concurrent change', 'if (rereadChanged) { // guard: reread-concurrency', 'if (false) { // guard: reread-concurrency'],
    ['workspace reread', 'for (let i = 0; i < workspaces.length; i += 1)', 'for (let i = 0; i < 0; i += 1)'],
    ['final case reread', 'rereadChanged = true; // guard: final-case-reread', 'rereadChanged = false; // guard: final-case-reread'],
    ['payload validation', 'if (result?.valid !== true)', 'if (false)'],
  ];
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'paired-export-mutations-'));
  const mutantUrl = pathToFileURL(path.join(tempDir, 'paired-backup.mjs'));
  try {
    for (const [name, pattern, replacement] of guards) {
      assert.ok(source.includes(pattern), `mutation pattern absent: ${name}`);
      const mutant = source.replace(pattern, replacement);
      await fs.writeFile(mutantUrl, mutant.replace(/from "(\.\/[^" ]+)"/g, (_, rel) => `from "${new URL(rel, moduleUrl).href}"`));
      const run = spawnSync(process.execPath, [fileURLToPath(import.meta.url)], {
        env: { ...process.env, PAIRED_BACKUP_MODULE: mutantUrl.href }, encoding: 'utf8',
      });
      assert.equal(run.error, undefined, name);
      assert.notEqual(run.status, 0, `guard removal survived: ${name}`);
      assert.match(run.stderr, /AssertionError/, `expected AssertionError for ${name}: ${run.stderr}`);
      console.log(`Guard removal caught: ${name}`);
    }
  } finally { await fs.rm(tempDir, { recursive: true, force: true }); }
}

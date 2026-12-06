import fs from "node:fs/promises";
import path from "node:path";
import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { openStep } from "./helpers/guided-flow.js";
import {
  countWorkspaceRecords,
  readDatabaseVersions,
  readFirstWorkspace,
} from "./helpers/browser-persistence.js";

const QUESTION = "Who governs digital access passes?";
const SCOPE_OUT = "Vaccine clinical efficacy";

async function readDossiers(page) {
  return page.evaluate(async () => {
    const dossiers = await import("./src/core/research-dossier.js");
    const repo = dossiers.createDossierRepository({ backend: dossiers.createIndexedDbDossierBackend() });
    try {
      return await repo.list();
    } finally {
      repo.close();
    }
  });
}

async function readWorkspaces(page) {
  return page.evaluate(async () => {
    const storage = await import("./src/core/workspace-storage.js");
    const repo = storage.createWorkspaceRepository({ backend: storage.createIndexedDbWorkspaceBackend() });
    try {
      return await repo.list({ includeArchived: true });
    } finally {
      repo.close();
    }
  });
}

async function createPairedCase(page) {
  await page.goto("./");
  await page.locator("#langEn").click();
  await page.locator("#topicInput").fill(QUESTION);
  await page.locator("#caseFold > summary").click();
  await page.getByLabel("Out of scope", { exact: true }).fill(SCOPE_OUT);
  await page.locator("#sourcesFold > summary").click();

  const add = page.locator('[data-source-form="add"]');
  await add.locator('[data-source-field="title"]').fill("Primary Policy Report");
  await add.locator('[data-source-field="url"]').fill("https://example.org/policy");
  await add.locator('[data-source-action="add-source"]').click();
  const row = page.locator("#sourcesBody > ol > [data-source-row]").last();
  await expect(row).toBeVisible();

  await row.locator(':scope > .j-flow-row > [data-source-action="new-excerpt"]').click();
  const excerptForm = row.locator("[data-excerpt-form]");
  await excerptForm.locator('[data-source-field="text"]').fill("Access depends on credential status.");
  await excerptForm.locator('[data-source-field="locator"]').fill("p. 7");
  await excerptForm.locator('[data-source-action="save-excerpt"]').click();
  const excerpt = row.locator("[data-excerpt-row]").last();
  await excerpt.locator('[data-source-action="matches"]').click();
  await excerpt.locator('[data-source-field="reason"]').fill("Verified against PDF.");
  await excerpt.locator('[data-source-action="check-excerpt"]').click();
  await expect(excerpt.locator('[data-source-action="reopen"]')).toBeVisible();

  const sample = JSON.parse(await fs.readFile(path.join(process.cwd(), "fixtures", "sample-analysis-en.json"), "utf8"));
  await openStep(page, "answer");
  await page.locator("#jsonInput").fill(JSON.stringify(sample));
  await page.locator("#importBtn").click();
  await expect(page.locator("#reviewPanel")).toBeVisible();
  await expect.poll(() => readFirstWorkspace(page)).toBeTruthy();
  await expect.poll(async () => (await readDossiers(page))[0]?.analyses?.length || 0).toBe(1);

  // Promote the checked excerpt as canonical evidence so promotion pointers are also linked.
  const fold = page.locator("#case-evidence [data-case-sources]");
  await fold.locator(":scope > summary").click();
  await fold.getByRole("button", { name: "Make it evidence" }).click();
  const form = fold.locator("[data-promote-form]");
  await form.locator('[data-promote-field="basis"]').selectOption("source_based");
  await form.locator('[data-promote-field="confidence"]').selectOption("medium");
  await form.locator('[data-promote-field="evidence_strength"]').selectOption("4");
  await form.locator('[data-promote-field="source_type"]').fill("Official report");
  await form.locator('[data-promote-field="uncertainty"]').fill("Limited to published policy scope.");
  await form.getByRole("button", { name: "Review the change" }).click();
  await expect(page.locator("#resolutionDialog")).toBeVisible();
  await page.locator("#resolutionReviewer").fill("Rana Analyst");
  await page.locator("#resolutionConfirm").check();
  await page.locator("#resolutionCommit").click();
  await expect(page.locator("#resolutionBackdrop")).not.toHaveClass(/show/);
  await expect.poll(async () => (await readDossiers(page))[0]?.excerpts?.[0]?.promotions?.length || 0).toBe(1);
}


async function selectCase(page) {
  await page.locator('#workspaceSaveState').click();
  const select = page.locator('#pairedBackupCaseSelect');
  const id = await select.locator('option').nth(1).getAttribute('value');
  await select.selectOption(id);
  return id;
}

// Native repositories seed damaged/missing answers without bypassing the actual export UI.
async function seedCase(page, { damage = '', question = 'Case <img src=x onerror=alert(1)> قضية' } = {}) {
  const samples = await Promise.all(['sample-analysis-en.json', 'sample-analysis-bio-en.json'].map(async (file) => JSON.parse(await fs.readFile(path.join(process.cwd(), 'fixtures', file), 'utf8'))));
  return page.evaluate(async ({ damage, question, samples }) => {
    const contracts = await import('./src/core/workspace-contract.js');
    const storage = await import('./src/core/workspace-storage.js');
    const dossiers = await import('./src/core/research-dossier.js');
    const backend = storage.createIndexedDbWorkspaceBackend();
    const workspaceRepository = storage.createWorkspaceRepository({ backend });
    const dossierRepository = dossiers.createDossierRepository({ backend: dossiers.createIndexedDbDossierBackend() });
    try {
      let dossier = await dossiers.createDossier({ framing: { question } });
      const ids = [];
      for (const [lens, analysis, contract] of [
        ['strategic', samples[0], 'strategic-analysis-v1'],
        ['biopolitical', samples[1], 'biopolitical-training-map-v2'],
      ]) {
        const workspace = await contracts.createWorkspace({ analysis,
          manifest: { id: lens, contractId: contract, schemaVersion: analysis.schema_version } });
        await workspaceRepository.create(workspace);
        ids.push(workspace.workspace_id);
        dossier = await dossiers.linkAnalysis(dossier, { workspace_id: workspace.workspace_id,
          revision_id: workspace.head_revision_id, payload_checksum: workspace.revisions[0].payload_checksum });
        if (damage === 'mixed' || damage === lens) {
          if (lens === 'strategic') await workspaceRepository.remove(workspace.workspace_id);
          else {
            workspace.working_draft.canonical_payload.subject.title += ' tampered';
            await backend.put(workspace);
          }
        }
      }
      await dossierRepository.create(dossier);
      return { dossier, ids };
    } finally { workspaceRepository.close(); dossierRepository.close(); }
  }, { damage, question, samples });
}

test('exports the case, checked source, excerpt, promotion and complete answer without changing local records', async ({ page }, testInfo) => {
  await createPairedCase(page);
  const original = await readDossiers(page);
  const workspace = await readFirstWorkspace(page);
  const versions = await readDatabaseVersions(page);
  await selectCase(page);
  await expect(page.locator('#pairedExportPreflight')).toContainText('Linked answers: 1. Links: 1. Sources: 1. Excerpts: 1.');
  const downloadPromise = page.waitForEvent('download');
  await page.locator('#pairedBackupExport').click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toContain('-full-backup.json');
  const saved = testInfo.outputPath(download.suggestedFilename());
  await download.saveAs(saved);
  const archive = JSON.parse(await fs.readFile(saved, 'utf8'));
  expect(archive.artifact).toBe('Jarbou3iCaseArchive');
  expect(archive.workspaces).toHaveLength(1);
  expect(archive.workspaces[0].workspace).toEqual(workspace);
  const { integrity_status, ...dossier } = original[0];
  expect(archive.dossier).toEqual(dossier);
  expect(archive.manifest.references.length).toBeGreaterThanOrEqual(1);
  expect(await readDossiers(page)).toEqual(original);
  expect(await readFirstWorkspace(page)).toEqual(workspace);
  expect(await readDatabaseVersions(page)).toEqual(versions);
  await expect(page.locator('#pairedBackupStatus')).toContainText('The full backup was exported.');
  await expect(page.locator('#pairedBackupSection input[type=file]')).toHaveCount(0);
  const accessibility = await new AxeBuilder({ page }).include('#workspaceDialog').analyze();
  expect(accessibility.violations).toEqual([]);
});

test('exports both linked lenses and renders an untrusted case question as isolated text', async ({ page }, testInfo) => {
  await page.goto('./');
  await page.locator('#langEn').click();
  const { ids, dossier } = await seedCase(page);
  await selectCase(page);
  await expect(page.locator('#pairedExportPreflight')).toContainText('Linked answers: 2. Links: 2.');
  await expect(page.locator('#pairedBackupQuestion bdi')).toHaveText(dossier.framing.question);
  await expect(page.locator('#pairedBackupQuestion img')).toHaveCount(0);
  const pending = page.waitForEvent('download');
  await page.locator('#pairedBackupExport').click();
  const download = await pending;
  const saved = testInfo.outputPath('both-lenses.json');
  await download.saveAs(saved);
  const archive = JSON.parse(await fs.readFile(saved, 'utf8'));
  expect(archive.manifest.workspaces.map((entry) => entry.workspace_id).sort()).toEqual(ids.sort());
  expect(archive.workspaces.map((entry) => entry.workspace.analysis_identity.lens_id).sort()).toEqual(['biopolitical', 'strategic']);
});

for (const [lang, missing, damaged] of [
  ['En', 'Missing answer IDs:', 'Damaged answer IDs:'],
  ['Ar', 'معرّفات الإجابات المفقودة:', 'معرّفات الإجابات التالفة:'],
  ['Fr', 'Identifiants des réponses manquantes :', 'Identifiants des réponses endommagées :'],
]) {
  test(`${lang}: refuses a mixed missing/damaged case and labels both isolated IDs`, async ({ page }) => {
    await page.goto('./');
    await page.locator(`#lang${lang}`).click();
    const { ids } = await seedCase(page, { damage: 'mixed' });
    await selectCase(page);
    const preflight = page.locator('#pairedExportPreflight');
    await expect(preflight).toContainText(missing);
    await expect(preflight).toContainText(damaged);
    for (const id of ids) await expect(preflight.locator('bdi[dir=ltr]').filter({ hasText: id })).toHaveText(id);
    await expect(page.locator('#pairedBackupExport')).toBeDisabled();
    await expect(preflight).not.toContainText('(s)');
  });
}

test('refuses concurrent change at the final reread and isolates the labelled error code', async ({ page }) => {
  await page.goto('./');
  await page.locator('#langEn').click();
  await seedCase(page);
  await selectCase(page);
  await expect(page.locator('#pairedBackupExport')).toBeEnabled();
  await page.evaluate(() => {
    const get = IDBObjectStore.prototype.get;
    const counts = new Map();
    IDBObjectStore.prototype.get = function (...args) {
      const request = get.apply(this, args);
      if (this.name === 'workspaces') {
        const n = (counts.get(args[0]) || 0) + 1;
        counts.set(args[0], n);
        if (n === 2) request.addEventListener('success', () => {
          request.result.metadata.title += ' concurrent edit';
        });
      }
      return request;
    };
  });
  const downloads = [];
  page.on('download', (download) => downloads.push(download));
  await page.locator('#pairedBackupExport').click();
  await expect(page.locator('#pairedBackupStatus')).toContainText('Error code:');
  await expect(page.locator('#pairedBackupStatus bdi[dir=ltr]')).toHaveText('PAIRED_BACKUP_CHANGED_DURING_EXPORT');
  expect(downloads).toHaveLength(0);
});

test('ordinary dialog renders do not run the full export preflight', async ({ page }) => {
  await page.goto('./');
  await page.locator('#langEn').click();
  await seedCase(page);
  await page.evaluate(() => {
    window.__workspaceGets = 0;
    const get = IDBObjectStore.prototype.get;
    IDBObjectStore.prototype.get = function (...args) {
      if (this.name === 'workspaces') window.__workspaceGets += 1;
      return get.apply(this, args);
    };
  });
  await page.locator('#workspaceSaveState').click();
  await expect(page.locator('#pairedBackupCaseSelect')).toBeVisible();
  expect(await page.evaluate(() => window.__workspaceGets)).toBe(0);
  const id = await page.locator('#pairedBackupCaseSelect option').nth(1).getAttribute('value');
  await page.locator('#pairedBackupCaseSelect').selectOption(id);
  await expect(page.locator('#pairedBackupExport')).toBeEnabled();
  const checked = await page.evaluate(() => window.__workspaceGets);
  expect(checked).toBe(2);
  await page.locator('#workspaceClose').click();
  await page.locator('#workspaceSaveState').click();
  await expect(page.locator('#pairedBackupCaseSelect')).toBeVisible();
  expect(await page.evaluate(() => window.__workspaceGets)).toBe(checked);
});

import { test, expect } from '@playwright/test';
import fs from 'node:fs/promises';
import { openSetup } from './helpers/guided-flow.js';

// The pure decision matrix is covered in Node; these tests exercise real UI boundaries.
test.beforeEach(async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'chromium', 'Storage guidance wiring is covered in Chromium.');
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'storage', { configurable: true, value: {
      persisted: async () => false, persist: async () => false,
      estimate: async () => ({ usage: 1, quota: 100 }),
    } });
  });
  await page.goto('./');
  await page.locator('#langEn').click();
});

async function seed(page, mode = 'ready') {
  const sample = JSON.parse(await fs.readFile(new URL('../fixtures/sample-analysis-en.json', import.meta.url)));
  return page.evaluate(async ({ sample, mode }) => {
    const d = await import('./src/core/research-dossier.js');
    const s = await import('./src/core/workspace-storage.js');
    const w = await import('./src/core/workspace-contract.js');
    const dr = d.createDossierRepository({ backend: d.createIndexedDbDossierBackend() });
    const wr = s.createWorkspaceRepository({ backend: s.createIndexedDbWorkspaceBackend() });
    try {
      let workspace = await w.createWorkspace({ analysis: sample });
      let dossier = await d.createDossier({ framing: { question: 'Storage guidance case' } });
      dossier = await d.linkAnalysis(dossier, { workspace_id: workspace.workspace_id, revision_id: workspace.head_revision_id, payload_checksum: workspace.revisions[0].payload_checksum });
      if (['repair', 'reconciled'].includes(mode)) {
        const p = await import('./src/core/promotion.js');
        const { commitResolution } = await import('./src/core/resolution-transaction.js');
        dossier = await d.addSource(dossier, { title: 'Report', url: 'https://example.org/report' });
        dossier = await d.addExcerpt(dossier, dossier.sources[0].source_id, { text: 'Checked excerpt', locator: 'p. 3' });
        dossier = await d.checkExcerpt(dossier, dossier.excerpts[0], { status: 'matches', reason: 'Read the page' });
        const basis = { text: 'Checked excerpt', locator: 'p. 3', source: { title: 'Report', url: 'https://example.org/report', source_date: '' } };
        const payload = structuredClone(sample);
        payload.evidence.items.push({ ...payload.evidence.items[0], id: 'E999', claim: 'Checked excerpt', source_title: 'Report', source_url: 'https://example.org/report' });
        const context = { dossier_id: dossier.dossier_id, excerpt_id: dossier.excerpts[0].excerpt_id, source_id: dossier.sources[0].source_id, evidence_id: 'E999', kind: 'new', basis };
        const validate = () => ({ valid: true, errors: [], warnings: [] });
        const prepared = await p.preparePromotion(workspace, payload, { validate, dossier, promotion: context });
        workspace = await commitResolution(prepared.workspace, prepared.proposal, { validate, reviewer: { reviewer_id: 'local', display_name: 'Analyst' }, rationale: 'Checked', approved: true });
        if (mode === 'repair') dossier = await d.addPromotion(dossier, context.excerpt_id, { workspace_id: workspace.workspace_id, revision_id: workspace.revisions[0].revision_id, evidence_id: 'E999', kind: 'fill' }, basis);
      }
      if (mode !== 'missing') await wr.create(workspace);
      await dr.create(dossier);
      return { dossierId: dossier.dossier_id, workspaceId: workspace.workspace_id, dossier, workspace };
    } finally { dr.close(); wr.close(); }
  }, { sample, mode });
}
// The case list is drawn last, so this waits for the whole open.
async function openStored(page, seeded) {
  await page.locator(`[data-workspace-open="${seeded.workspaceId}"]`).click();
  await expect(page.locator(`[data-case-row="${seeded.dossierId}"]`)).toHaveAttribute('aria-current', 'true');
}
async function selectCase(page, id) {
  await page.locator('#pairedBackupCaseSelect').selectOption(id);
}

for (const lang of ['En', 'Ar', 'Fr']) {
  test(`${lang}: denied persistence offers one action leading to a full backup download`, async ({ page }) => {
    const seeded = await seed(page);
    await page.locator(`#lang${lang}`).click();
    await page.locator('#workspaceSaveState').click();
    await page.locator('#workspaceProtectStorage').click();
    const guidance = page.locator('#storageGuidance');
    await expect(guidance).toHaveAttribute('data-state', 'denied');
    await expect(page.locator('#storageHealth')).toHaveAttribute('data-tone', 'warn');
    expect(await page.locator('#storageGuidanceAction').evaluate(el => Boolean(el.closest('[role=status], [aria-live]')))).toBe(false);
    await expect(guidance).toHaveAttribute('data-action', 'chooseCase');
    await page.locator('#storageGuidanceAction').click();
    await expect(page.locator('#pairedBackupCaseSelect')).toBeFocused();
    await selectCase(page, seeded.dossierId);
    await expect(guidance).toHaveAttribute('data-action', 'exportBackup');
    const pending = page.waitForEvent('download');
    await page.locator('#storageGuidanceAction').click();
    expect((await pending).suggestedFilename()).toContain('-full-backup.json');
    await expect(guidance).toHaveAttribute('data-state', 'downloaded');
    await expect(guidance).toHaveAttribute('data-action', 'saveFile');
    await expect(page.locator('#storageGuidanceAction')).toBeHidden();
    await expect.poll(() => page.locator('#workspaceDialog').evaluate(el => el.contains(document.activeElement))).toBe(true);
    await expect(page.locator('#pairedBackupSection input[type=file]')).toHaveCount(0);
  });
}

test('quota failure remains actionable when the saved-work dialog is opened', async ({ page }) => {
  const seeded = await seed(page);
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args) {
      if (this.name === 'workspaces') throw new DOMException('Storage full', 'QuotaExceededError');
      return put.apply(this, args);
    };
  });
  await page.locator('#loadSampleBtn').click();
  await expect(page.locator('#workspaceSaveState')).toHaveAttribute('data-state', 'error');
  await page.locator('#workspaceSaveState').click();
  await expect(page.locator('#storageGuidance')).toHaveAttribute('data-state', 'quota');
  await selectCase(page, seeded.dossierId);
  await expect(page.locator('#storageGuidance')).toHaveAttribute('data-action', 'exportBackup');
  const pending = page.waitForEvent('download');
  await page.locator('#storageGuidanceAction').click();
  expect((await pending).suggestedFilename()).toContain('-full-backup.json');
  await expect(page.locator('#storageGuidance')).toHaveAttribute('data-state', 'downloaded');
  await expect(page.locator('#storageGuidance')).toHaveAttribute('data-action', 'saveFile');
});

test('incomplete backup identifies missing answers and gives a non-destructive next action', async ({ page }) => {
  const seeded = await seed(page, 'missing');
  await page.locator('#workspaceSaveState').click();
  await selectCase(page, seeded.dossierId);
  await expect(page.locator('#storageGuidance')).toHaveAttribute('data-state', 'incomplete');
  await expect(page.locator('#storageHealth')).toHaveAttribute('data-tone', 'crit');
  await expect(page.locator('#storageGuidance')).toHaveAttribute('data-action', 'keepBackup');
  await expect(page.locator('#pairedExportPreflight bdi[dir=ltr]').filter({ hasText: seeded.workspaceId })).toHaveText(seeded.workspaceId);
  await expect(page.locator('#pairedBackupExport')).toBeDisabled();
  await expect(page.locator('#storageGuidanceAction')).toBeHidden();
});

test('a changed export offers a new preflight rather than a false success', async ({ page }) => {
  const seeded = await seed(page);
  await page.locator('#workspaceSaveState').click();
  await selectCase(page, seeded.dossierId);
  await expect(page.locator('#pairedBackupExport')).toBeEnabled();
  await page.evaluate(() => {
    const get = IDBObjectStore.prototype.get;
    const counts = new Map();
    IDBObjectStore.prototype.get = function (...args) {
      const request = get.apply(this, args);
      if (this.name === 'workspaces') {
        const count = (counts.get(args[0]) || 0) + 1;
        counts.set(args[0], count);
        if (count === 2) request.addEventListener('success', () => { request.result.metadata.title += ' changed'; });
      }
      return request;
    };
  });
  await page.locator('#pairedBackupExport').click();
  await expect(page.locator('#storageGuidance')).toHaveAttribute('data-state', 'changed');
  await expect(page.locator('#pairedBackupStatus bdi[dir=ltr]')).toHaveText('PAIRED_BACKUP_CHANGED_DURING_EXPORT');
  await page.locator('#storageGuidanceAction').click();
  await expect(page.locator('#storageGuidance')).toHaveAttribute('data-action', 'exportBackup');
});

for (const mode of ['repair', 'reconciled']) {
  test(`${mode}: actual promotion reconciliation feeds backup guidance`, async ({ page }) => {
    const seeded = await seed(page, mode);
    const other = await seed(page);
    await page.locator('#workspaceSaveState').click();
    await openStored(page, seeded);
    await selectCase(page, seeded.dossierId);
    await expect(page.locator('#storageGuidance')).toHaveAttribute('data-state', mode);
    if (mode === 'repair') await expect(page.locator('#storageHealth')).toHaveAttribute('data-tone', 'warn');
    await expect(page.locator('#storageGuidance')).toHaveAttribute('data-action', mode === 'repair' ? 'keepBackup' : 'exportBackup');
    await expect(page.locator('#pairedBackupExport')).toBeEnabled({ enabled: mode !== 'repair' });
    await page.locator('#pairedBackupCaseSelect').selectOption('');
    // Recovery status is scoped to the selected case, not every saved case.
    await expect(page.locator('#storageGuidance')).not.toHaveAttribute('data-state', mode);
    await selectCase(page, other.dossierId);
    await expect(page.locator('#pairedBackupExport')).toBeEnabled();
    await expect(page.locator('#storageGuidance')).not.toHaveAttribute('data-state', mode);
  });
}


test('a successful workspace save clears the previous quota failure', async ({ page }) => {
  await seed(page);
  await page.evaluate(() => {
    window.originalWorkspacePut = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args) {
      if (this.name === 'workspaces') throw new DOMException('Storage full', 'QuotaExceededError');
      return window.originalWorkspacePut.apply(this, args);
    };
  });
  await page.locator('#loadSampleBtn').click();
  await expect(page.locator('#workspaceSaveState')).toHaveAttribute('data-state', 'error');
  await page.locator('#workspaceSaveState').click();
  await expect(page.locator('#storageGuidance')).toHaveAttribute('data-state', 'quota');
  await expect(page.locator('#storageHealth')).toHaveAttribute('data-tone', 'warn');
  await page.locator('#workspaceClose').click();
  await page.evaluate(() => { IDBObjectStore.prototype.put = window.originalWorkspacePut; });
  await openSetup(page);
  await page.locator('#loadSampleBtn').click();
  await expect(page.locator('#workspaceSaveState')).toHaveAttribute('data-state', 'saved');
  await page.locator('#workspaceSaveState').click();
  await expect(page.locator('#storageGuidance')).toHaveAttribute('data-state', 'bestEffort');
  await expect(page.locator('#storageHealth')).toHaveAttribute('data-tone', 'ok');
});

for (const mode of ['missing', 'read-failed']) {
  test(`${mode}: reopening clears a failed preflight and offers a fresh check`, async ({ page }) => {
    const seeded = await seed(page, mode);
    if (mode === 'read-failed') await page.evaluate(() => {
      const get = IDBObjectStore.prototype.get;
      IDBObjectStore.prototype.get = function (...args) {
        if (this.name === 'dossiers') {
          IDBObjectStore.prototype.get = get;
          throw new Error('Read failed');
        }
        return get.apply(this, args);
      };
    });
    await page.locator('#workspaceSaveState').click();
    await selectCase(page, seeded.dossierId);
    await expect(page.locator('#storageGuidance')).toHaveAttribute('data-state', mode === 'missing' ? 'incomplete' : 'backupFailed');
    for (let redraw = 0; redraw < 2; redraw++) {
      await page.locator('#workspaceClose').click();
      if (redraw) await page.locator('#langFr').click();
      await page.locator('#workspaceSaveState').click();
      await expect(page.locator('#pairedBackupCaseSelect')).toHaveValue(seeded.dossierId);
      await expect(page.locator('#pairedBackupExport')).toBeDisabled();
      await expect(page.locator('#storageGuidance')).toHaveAttribute('data-action', 'checkCase');
      await expect(page.locator('#pairedExportPreflight')).toHaveAttribute('data-tone', 'idle');
    }
    if (mode === 'missing') await page.evaluate(async (workspace) => {
      const s = await import('./src/core/workspace-storage.js');
      const wr = s.createWorkspaceRepository({ backend: s.createIndexedDbWorkspaceBackend() });
      try { await wr.create(workspace); } finally { wr.close(); }
    }, seeded.workspace);
    await page.locator('#storageGuidanceAction').click();
    await expect(page.locator('#pairedBackupExport')).toBeEnabled();
  });
}

test('a check finished while an open is still redrawing survives the redraw', async ({ page }) => {
  const seeded = await seed(page);
  await page.locator('#workspaceSaveState').click();
  await expect(page.locator('#workspaceBackdrop')).toHaveClass(/show/);
  // Hold the open's redraw between its workspace list and its case list.
  await page.evaluate(() => {
    new MutationObserver((records, observer) => {
      observer.disconnect();
      const digest = crypto.subtle.digest.bind(crypto.subtle);
      crypto.subtle.digest = async (...args) => {
        crypto.subtle.digest = digest;
        await new Promise(resolve => { window.releaseRedraw = resolve; });
        return digest(...args);
      };
    }).observe(document.getElementById('workspaceList'), { childList: true });
  });
  await page.locator(`[data-workspace-open="${seeded.workspaceId}"]`).click();
  await page.waitForFunction(() => typeof window.releaseRedraw === 'function');
  await selectCase(page, seeded.dossierId);
  await expect(page.locator('#pairedBackupExport')).toBeEnabled();
  await page.evaluate(() => window.releaseRedraw());
  await expect(page.locator(`[data-case-row="${seeded.dossierId}"]`)).toHaveAttribute('aria-current', 'true');
  await expect(page.locator('#pairedBackupExport')).toBeEnabled();
  await expect(page.locator('#storageGuidance')).toHaveAttribute('data-action', 'exportBackup');
});

test('removing a linked workspace invalidates a successful preflight', async ({ page }) => {
  const seeded = await seed(page);
  await page.locator('#workspaceSaveState').click();
  await openStored(page, seeded);
  await selectCase(page, seeded.dossierId);
  await expect(page.locator('#pairedBackupExport')).toBeEnabled();
  await page.locator('#workspaceResetCurrent').click();
  await page.locator('#workspaceResetCurrent').click();
  await expect(page.locator(`[data-workspace-row="${seeded.workspaceId}"]`)).toHaveCount(0);
  await expect(page.locator('#pairedBackupExport')).toBeDisabled();
  await expect(page.locator('#storageGuidance')).toHaveAttribute('data-action', 'checkCase');
  await page.locator('#storageGuidanceAction').click();
  await expect(page.locator('#storageGuidance')).toHaveAttribute('data-state', 'incomplete');
});

test('reopening clears a successful export without automatically checking payloads', async ({ page }) => {
  const seeded = await seed(page);
  await page.locator('#workspaceSaveState').click();
  await selectCase(page, seeded.dossierId);
  await expect(page.locator('#pairedBackupExport')).toBeEnabled();
  const pending = page.waitForEvent('download');
  await page.locator('#pairedBackupExport').click();
  await pending;
  await expect(page.locator('#storageGuidance')).toHaveAttribute('data-state', 'downloaded');
  await page.locator('#workspaceClose').click();
  await page.locator('#workspaceSaveState').click();
  await expect(page.locator('#pairedBackupExport')).toBeDisabled();
  await expect(page.locator('#storageGuidance')).toHaveAttribute('data-action', 'checkCase');
  await page.locator('#storageGuidanceAction').click();
  await expect(page.locator('#pairedBackupExport')).toBeEnabled();
});

test('a later quota failure replaces successful export guidance before any redraw', async ({ page }) => {
  const seeded = await seed(page);
  await page.locator('#workspaceSaveState').click();
  await selectCase(page, seeded.dossierId);
  await expect(page.locator('#pairedBackupExport')).toBeEnabled();
  const pending = page.waitForEvent('download');
  await page.locator('#pairedBackupExport').click();
  await pending;
  await expect(page.locator('#storageGuidance')).toHaveAttribute('data-state', 'downloaded');
  await page.locator('#workspaceClose').click();
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args) {
      if (this.name === 'workspaces') throw new DOMException('Storage full', 'QuotaExceededError');
      return put.apply(this, args);
    };
  });
  await page.locator('#loadSampleBtn').click();
  await expect(page.locator('#workspaceSaveState')).toHaveAttribute('data-state', 'error');
  await expect(page.locator('#storageGuidance')).toHaveAttribute('data-state', 'quota');
});

for (const change of ['workspace', 'case']) {
  test(`${change}: saving invalidates preflight before the backup section redraws`, async ({ page }) => {
    const seeded = await seed(page);
    await page.locator('#workspaceSaveState').click();
    await openStored(page, seeded);
    await selectCase(page, seeded.dossierId);
    await expect(page.locator('#pairedBackupExport')).toBeEnabled();
    if (change === 'workspace') {
      await page.locator('#workLife').getByRole('button', { name: 'Edit draft' }).click();
      await page.locator('[data-editor-path="/subject"]').click();
      const field = page.locator('#editorField');
      const subject = JSON.parse(await field.inputValue());
      subject.title = 'Changed after backup check';
      await field.fill(JSON.stringify(subject));
      await field.press('Control+Enter');
      await page.locator('#editorSave').click();
      await expect(page.locator('#editorDirty')).toContainText('No unsaved');
    } else {
      await page.locator('#workspaceClose').click();
      await openSetup(page);
      await page.locator('[data-flow-step="topic"]').click();
      await page.locator('#topicInput').fill('Case changed after backup check');
      await expect.poll(() => page.evaluate(async (id) => {
        const d = await import('./src/core/research-dossier.js');
        const dr = d.createDossierRepository({ backend: d.createIndexedDbDossierBackend() });
        try { return (await dr.get(id)).framing.question; } finally { dr.close(); }
      }, seeded.dossierId)).toBe('Case changed after backup check');
    }
    await expect(page.locator('#pairedBackupExport')).toBeDisabled();
    await expect(page.locator('#storageGuidance')).toHaveAttribute('data-action', 'checkCase');
  });
}

test('unknown browser protection is presented with a neutral tone', async ({ page }) => {
  await page.evaluate(() => { Object.defineProperty(navigator, 'storage', { configurable: true, value: undefined }); });
  await page.locator('#workspaceSaveState').click();
  await expect(page.locator('#storageGuidance')).toHaveAttribute('data-state', 'unknown');
  await expect(page.locator('#storageHealth')).toHaveAttribute('data-tone', 'idle');
});

for (const action of ['workspaceResetCurrent', 'workspaceResetAll', 'removeCase']) {
  test(`${action}: removal clears quota and promotion recovery observations`, async ({ page }) => {
    const seeded = await seed(page, 'repair');
    await page.locator('#workspaceSaveState').click();
    await openStored(page, seeded);
    await selectCase(page, seeded.dossierId);
    await expect(page.locator('#storageGuidance')).toHaveAttribute('data-state', 'repair');
    await selectCase(page, '');
    await page.locator('#workspaceClose').click();
    await page.evaluate(() => {
      const put = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function (...args) {
        if (this.name === 'workspaces') throw new DOMException('Storage full', 'QuotaExceededError');
        return put.apply(this, args);
      };
      window.restoreWorkspacePut = () => { IDBObjectStore.prototype.put = put; };
    });
    await openSetup(page);
    await page.locator('#loadSampleBtn').click();
    await expect(page.locator('#workspaceSaveState')).toHaveAttribute('data-state', 'error');
    await page.locator('#workspaceSaveState').click();
    await expect(page.locator('#storageGuidance')).toHaveAttribute('data-state', 'quota');
    await page.evaluate(() => window.restoreWorkspacePut());
    if (action === 'workspaceResetCurrent') {
      await openStored(page, seeded);
      await expect(page.locator('#workspaceResetCurrent')).toBeEnabled();
    }
    const button = action === 'removeCase' ? page.locator(`[data-case-remove="${seeded.dossierId}"]`) : page.locator(`#${action}`);
    await button.click();
    await button.click();
    if (action === 'removeCase') await expect(page.locator(`[data-case-row="${seeded.dossierId}"]`)).toHaveCount(0);
    else await expect(page.locator(`[data-workspace-row="${seeded.workspaceId}"]`)).toHaveCount(0);
    await expect(page.locator('#storageGuidance')).not.toHaveAttribute('data-state', 'quota');
    // A reset announces itself after its last read; records written back earlier could be read by it.
    if (action !== 'removeCase') await expect(page.locator('#workspaceStatus')).toHaveText(action === 'workspaceResetAll' ? /were removed/ : /workspace was removed/);
    await page.locator('#workspaceClose').click();
    // Restore the same records without opening them: deleted-session observations must not return.
    await page.evaluate(async ({ action, seeded }) => {
      const d = await import('./src/core/research-dossier.js');
      const s = await import('./src/core/workspace-storage.js');
      const dr = d.createDossierRepository({ backend: d.createIndexedDbDossierBackend() });
      const wr = s.createWorkspaceRepository({ backend: s.createIndexedDbWorkspaceBackend() });
      try {
        if (action !== 'removeCase') await wr.create(seeded.workspace);
        if (action !== 'workspaceResetCurrent') await dr.create(seeded.dossier);
      } finally { dr.close(); wr.close(); }
    }, { action, seeded });
    await page.locator('#workspaceSaveState').click();
    await selectCase(page, seeded.dossierId);
    await expect(page.locator('#storageGuidance')).toHaveAttribute('data-action', 'checkCase');
    await expect(page.locator('#storageGuidance')).not.toHaveAttribute('data-state', 'repair');
  });
}

for (const control of ['storageGuidanceAction', 'pairedBackupExport']) {
  test(`${control}: export keeps keyboard focus inside the saved-work dialog`, async ({ page }) => {
    const seeded = await seed(page);
    await page.locator('#workspaceSaveState').click();
    await selectCase(page, seeded.dossierId);
    await expect(page.locator('#storageGuidance')).toHaveAttribute('data-action', 'exportBackup');
    await page.evaluate(() => {
      const digest = crypto.subtle.digest.bind(crypto.subtle);
      crypto.subtle.digest = async (...args) => {
        crypto.subtle.digest = digest;
        await new Promise(resolve => { window.releaseExport = resolve; });
        return digest(...args);
      };
    });
    const pending = page.waitForEvent('download');
    await page.locator(`#${control}`).focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('#storageGuidance')).toHaveAttribute('data-state', 'checking');
    await expect.poll(() => page.locator('#workspaceDialog').evaluate(el => el.contains(document.activeElement) && !document.activeElement.disabled)).toBe(true);
    await page.waitForFunction(() => typeof window.releaseExport === 'function');
    await page.evaluate(() => window.releaseExport());
    await pending;
    await expect(page.locator('#storageGuidanceAction')).toBeHidden();
    await expect.poll(() => page.locator('#workspaceDialog').evaluate(el => el.contains(document.activeElement))).toBe(true);
  });
}

test('French guidance uses the same dossier terminology as the backup picker', async ({ page }) => {
  await seed(page);
  await page.locator('#langFr').click();
  await page.locator('#workspaceSaveState').click();
  await expect(page.locator('#storageGuidanceAction')).toContainText(/dossier/i);
});

for (const operation of ['preflight', 'export']) {
test(`redrawing during ${operation} preserves its result`, async ({ page }) => {
  const seeded = await seed(page);
  await page.locator('#workspaceSaveState').click();
  // Opening hashes the records: pause only once that is over, or the pause takes one of those calls.
  await expect(page.locator('#workspaceBackdrop')).toHaveClass(/show/);
  if (operation === 'export') {
    await selectCase(page, seeded.dossierId);
    await expect(page.locator('#pairedBackupExport')).toBeEnabled();
  }
  await page.evaluate(() => {
    const digest = crypto.subtle.digest.bind(crypto.subtle);
    crypto.subtle.digest = async (...args) => {
      crypto.subtle.digest = digest;
      await new Promise(resolve => { window.releasePreflight = resolve; });
      return digest(...args);
    };
  });
  const pending = operation === 'export' ? page.waitForEvent('download') : null;
  if (operation === 'export') await page.locator('#pairedBackupExport').click();
  else await selectCase(page, seeded.dossierId);
  await expect(page.locator('#storageGuidance')).toHaveAttribute('data-state', 'checking');
  await page.waitForFunction(() => typeof window.releasePreflight === 'function');
  await page.locator('#workspaceClose').click();
  await page.locator('#workspaceSaveState').click();
  // The dialog shows only once its redraw has finished.
  await expect(page.locator('#workspaceBackdrop')).toHaveClass(/show/);
  await expect(page.locator('#pairedBackupCaseSelect')).toHaveValue(seeded.dossierId);
  await expect(page.locator('#pairedBackupExport')).toBeDisabled();
  await expect(page.locator('#storageGuidance')).toHaveAttribute('data-action', 'wait');
  await page.evaluate(() => window.releasePreflight());
  if (pending) {
    await pending;
    await expect(page.locator('#storageGuidance')).toHaveAttribute('data-state', 'downloaded');
    await expect(page.locator('#pairedBackupStatus')).toContainText('The full backup was exported.');
  }
  await expect(page.locator('#pairedBackupExport')).toBeEnabled();
});
}

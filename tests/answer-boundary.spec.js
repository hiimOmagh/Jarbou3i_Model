import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import { openStep } from './helpers/guided-flow.js';
import { readIntakeDraft, readFirstWorkspace } from './helpers/browser-persistence.js';
const data = JSON.parse(fs.readFileSync('fixtures/sample-analysis-en.json', 'utf8'));
async function capture(page) { await page.evaluate(() => { window.__copies=[]; Object.defineProperty(navigator.clipboard,'writeText',{configurable:true,value:async text=>window.__copies.push(text)}); }); }
for (const access of ['none','web','provided']) test(`copied ${access} boundary survives trip reload, answer reload and lens switch`, async ({page}) => {
  await page.goto('./'); await page.locator('#langEn').click(); await capture(page);
  if (access === 'provided') {
    const id = await page.evaluate(async () => {
      const m = await import('./src/core/research-dossier.js');
      let d = await m.createDossier({framing:{question:'Boundary matrix'}});
      d = await m.addSource(d,{title:'Original title',send:true});
      const repo=m.createDossierRepository({backend:m.createIndexedDbDossierBackend()});
      try { await repo.create(d); return d.dossier_id; } finally { repo.close(); }
    });
    await page.locator('#workspaceSaveState').click();
    await page.locator(`[data-case-open="${id}"]`).click();
    await page.locator('#workspaceClose').click();
  }
  await page.locator('#topicInput').fill('Boundary matrix');
  await openStep(page,'settings'); await page.locator('#evidenceAccess').selectOption(access);
  await openStep(page,'prompt'); await page.locator('#copyPromptBtn').click();
  await expect.poll(async()=> (await readIntakeDraft(page))?.sent_boundary?.boundary?.access).toBe(access);
  await openStep(page,'settings'); await page.locator('#evidenceAccess').selectOption(access==='none'?'web':'none');
  await page.reload(); await capture(page);
  await openStep(page,'answer');
  const draft=structuredClone(data); delete draft.tools; delete draft.narrative;
  await page.locator('#jsonInput').fill(JSON.stringify(draft));
  await expect(page.locator('#repairPromptBtn')).toHaveText('Copy a prompt to complete it');
  await page.locator('#repairPromptBtn').click();
  expect(await page.evaluate(()=>window.__copies.at(-1))).toContain(access === 'provided' ? 'Source access for this task is set to: supplied sources only' : `Source access for this task is set to: ${access}.`);
  if (access === 'provided') expect(await page.evaluate(()=>window.__copies.at(-1))).toContain('Original title');
  await page.locator('#jsonInput').fill(JSON.stringify(data));
  await page.locator('#importBtn').click();
  await expect.poll(async()=> (await readFirstWorkspace(page))?.metadata?.answer_boundary?.access).toBe(access);
  await page.reload(); await capture(page);
  await page.locator('[data-other-lens]').click(); await openStep(page,'lens');
  await page.locator('#analysisLens [data-lens="strategic"]').click();
  await page.locator('#improveCopy').click();
  expect(await page.evaluate(()=>window.__copies.at(-1))).toContain(access === 'provided' ? 'Source access for this task is set to: supplied sources only' : `Source access for this task is set to: ${access}.`);
});

test('conceptual draft boundary shows calm Conceptual draft verdict without claiming verified approval', async ({ page }) => {
  await page.goto('./');
  await page.locator('#langEn').click();
  await page.locator('#topicInput').fill('Conceptual grid stability');
  await openStep(page, 'settings');
  await page.locator('#evidenceAccess').selectOption('none');
  await openStep(page, 'prompt');
  await page.locator('#copyPromptBtn').click();
  await openStep(page, 'answer');
  const conceptual = structuredClone(data);
  const placeholderItem = {
    id: 'E1',
    claim: 'Unsourced conceptual inference; not evidence',
    basis: 'inference',
    source_title: 'UNSOURCED MODEL SYNTHESIS — PLACEHOLDER',
    source_url: '',
    source_date: '',
    source_type: 'none',
    source_note: 'No external source access; publication-blocking placeholder',
    evidence_strength: 1,
    uncertainty: 'High: no external source was available to test this inference.',
    counter_evidence: 'Not assessed without source access',
    confidence: 'low',
  };
  conceptual.evidence.items = [placeholderItem];
  await page.locator('#jsonInput').fill(JSON.stringify(conceptual));
  await page.locator('#importBtn').click();
  const orientation = page.locator('#case-overview');
  await expect(orientation).toBeVisible();
  await expect(orientation.locator('#resultsOrientationTitle')).toHaveText('Conceptual draft — no external sources');
  await expect(orientation.locator('[data-orientation="gate"]')).toHaveAttribute('data-tone', 'warn');
  await expect(orientation).not.toContainText('Checks passed');

  // Same placeholder evidence under web access must stay critical, not conceptual.
  await page.goto('./');
  await page.locator('#langEn').click();
  await page.locator('#topicInput').fill('Web boundary non-conceptual check');
  await openStep(page, 'settings');
  await page.locator('#evidenceAccess').selectOption('web');
  await openStep(page, 'prompt');
  await page.locator('#copyPromptBtn').click();
  await openStep(page, 'answer');
  await page.locator('#jsonInput').fill(JSON.stringify(conceptual));
  await page.locator('#importBtn').click();
  await expect(orientation.locator('#resultsOrientationTitle')).toHaveText('Do not publish yet');
  await expect(orientation.locator('[data-orientation="gate"]')).toHaveAttribute('data-tone', 'crit');
});

test('localized Biopolitics conceptual draft shows calm verdict only when structurally complete', async ({ page }) => {
  const bioFr = JSON.parse(fs.readFileSync('fixtures/sample-analysis-bio-fr.json', 'utf8').replaceAll('"E2"', '"E1"'));
  await page.goto('./');
  await page.locator('#langFr').click();
  await page.locator('#topicInput').fill('Brouillon biopolitique');
  await openStep(page, 'lens');
  await page.locator('[data-lens="biopolitical"]').click();
  await openStep(page, 'settings');
  await page.locator('#analysisLang').selectOption('fr');
  await page.locator('#evidenceAccess').selectOption('none');
  await openStep(page, 'prompt');
  await page.locator('#copyPromptBtn').click();
  await openStep(page, 'answer');

  const phFr = await page.evaluate(() => {
    const raw = window.Jarbou3iBiopolitics.buildSchemaTemplate('fr', 'research', 'none');
    return JSON.parse(raw.slice(raw.indexOf('{'))).evidence.items;
  });
  const conceptualBio = structuredClone(bioFr);
  conceptualBio.evidence.items = phFr;
  await page.locator('#jsonInput').fill(JSON.stringify(conceptualBio));
  await page.locator('#importBtn').click();

  const orientation = page.locator('#case-overview');
  await expect(orientation.locator('#resultsOrientationTitle')).toHaveText('Brouillon conceptuel — sans sources externes');
  await expect(orientation.locator('[data-orientation="gate"]')).toHaveAttribute('data-tone', 'warn');

  // Exported Biopolitics HTML report matches the overview verdict.
  await page.locator('#reviewNav [data-bio-review="exports"]').click();
  const [bioDownload] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('#exportHtml').click(),
  ]);
  const bioStream = await bioDownload.createReadStream();
  const bioHtmlChunks = [];
  for await (const chunk of bioStream) bioHtmlChunks.push(chunk);
  const bioHtml = Buffer.concat(bioHtmlChunks).toString('utf8');
  expect(bioHtml).toContain('Brouillon conceptuel — sans sources externes');
  expect(bioHtml).toContain('data-tone="warn"');

  // Structural gaps (consent_status unknown) must keep Review needed, never Conceptual draft.
  const incompleteBio = structuredClone(conceptualBio);
  incompleteBio.consent_exit.consent_status = 'unknown';
  await page.goto('./');
  await page.locator('#langFr').click();
  await page.locator('#topicInput').fill('Brouillon biopolitique incomplet');
  await openStep(page, 'lens');
  await page.locator('[data-lens="biopolitical"]').click();
  await openStep(page, 'settings');
  await page.locator('#analysisLang').selectOption('fr');
  await page.locator('#evidenceAccess').selectOption('none');
  await openStep(page, 'prompt');
  await page.locator('#copyPromptBtn').click();
  await openStep(page, 'answer');
  await page.locator('#jsonInput').fill(JSON.stringify(incompleteBio));
  await page.locator('#importBtn').click();
  await expect(orientation.locator('#resultsOrientationTitle')).toHaveText('Révision nécessaire');
});

test('Arabic Biopolitics conceptual draft shows localized verdict in overview and report', async ({ page }) => {
  const bioAr = JSON.parse(fs.readFileSync('fixtures/sample-analysis-bio-ar.json', 'utf8').replaceAll('"E2"', '"E1"'));
  await page.goto('./');
  await page.locator('#topicInput').fill('مسودة مفاهيمية بالسياسة الحيوية');
  await openStep(page, 'lens');
  await page.locator('[data-lens="biopolitical"]').click();
  await openStep(page, 'settings');
  await page.locator('#evidenceAccess').selectOption('none');
  await openStep(page, 'prompt');
  await page.locator('#copyPromptBtn').click();
  await openStep(page, 'answer');
  const phAr = await page.evaluate(() => {
    const raw = window.Jarbou3iBiopolitics.buildSchemaTemplate('ar', 'research', 'none');
    return JSON.parse(raw.slice(raw.indexOf('{'))).evidence.items;
  });
  const conceptualAr = structuredClone(bioAr);
  conceptualAr.evidence.items = phAr;
  await page.locator('#jsonInput').fill(JSON.stringify(conceptualAr));
  await page.locator('#importBtn').click();
  const orientation = page.locator('#case-overview');
  await expect(orientation.locator('#resultsOrientationTitle')).toHaveText('مسودة مفاهيمية — دون مصادر خارجية');
  await expect(orientation.locator('[data-orientation="gate"]')).toHaveAttribute('data-tone', 'warn');
});

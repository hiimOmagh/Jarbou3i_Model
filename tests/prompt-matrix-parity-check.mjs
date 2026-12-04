// Check both production prompt builders against bytes captured by Copy prompt in
// golden-prompts.spec.js. This check never updates that browser-owned oracle.
// Keep the browser Copy/Preview specs: they cover DOM wiring and clipboard IO.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ar from '../src/locales/ar.js';
import en from '../src/locales/en.js';
import fr from '../src/locales/fr.js';
import { planSourcePrompt } from '../src/core/source-prompt-budget.js';

const started = performance.now();
const read = (path) => fs.readFileSync(new URL(path, import.meta.url), 'utf8');
const goldens = JSON.parse(read('./fixtures/golden-prompts.json'));
const window = {};
window.window = window;
const runtime = vm.createContext({ window, URL });
for (const file of ['biopolitics-sample-i18n.js', 'biopolitics.js', 'ai-interchange.js']) {
  new vm.Script(read(`../src/${file}`), { filename: file }).runInContext(runtime);
}
const bio = window.Jarbou3iBiopolitics;
assert.ok(window.Jarbou3iAiInterchange, 'load the same interchange contract as the browser');

// Strategic's prompt and schema functions live in the browser's app module.
// Execute their unchanged source without booting the DOM shell, using the same
// production interchange global that app.js binds to AI_INTERCHANGE.
const app = read('../src/app.js');
const start = app.indexOf('function buildSchema(');
const end = app.indexOf('function sentPromptSources(', start);
assert.ok(start >= 0 && end > start, 'locate production strategic prompt functions');
new vm.Script(`const AI_INTERCHANGE = window.Jarbou3iAiInterchange;\n${app.slice(start, end)}`, {
  filename: 'app.js (prompt functions)',
}).runInContext(runtime);
const builders = { strategic: runtime.buildStrategicPrompt, biopolitical: bio?.buildPrompt };
for (const [lens, buildPrompt] of Object.entries(builders)) {
  assert.equal(typeof buildPrompt, 'function', `${lens}: production prompt API is available`);
}

// Inputs mirror promptFromUI in golden-prompts.spec.js, including its research
// mode and empty dossier. Framing labels come from the production catalog.
const topic = 'Who decides what the health pass protects?';
const timeframe = 'European Union, 2021–2023';
const sources = 'Regulation 2021/953 — https://eur-lex.europa.eu/eli/reg/2021/953/oj\nAttached report.pdf, page 7: access and mobility.';
const fields = {
  caseScopeIn: 'Digital health passes\nExit routes',
  caseScopeOut: 'Vaccine efficacy',
  caseTerms: 'Proportionality: least restrictive means that work',
  caseLimits: 'No procurement files',
  caseDone: 'Each exit route is sourced\nTwo rival accounts are tested',
};
const expectedKeys = [];
let bytes = 0;
for (const [lens, buildPrompt] of Object.entries(builders)) for (const [lang, words] of Object.entries({ ar, en, fr })) {
  for (const access of ['none', 'provided', 'web']) for (const full of [false, true]) {
    const key = `${lens}/${lang}/${access}/${full ? 'full' : 'minimal'}`;
    expectedKeys.push(key);
    assert.equal(typeof goldens[key], 'string', `${key}: missing browser golden`);
    const framing = full ? Object.entries(fields).map(([id, text]) =>
      `${words[id]}:\n${text.split('\n').map((line) => `- ${line}`).join('\n')}`,
    ).join('\n') : '';
    // lens changes encoded budget sizes, not the emitted source text. These
    // short sources fit either budget; pass the active lens just as the UI does.
    const plan = planSourcePrompt({
      lens, lang, enabled: access === 'provided',
      freeText: sources, precededByContext: true,
    });
    assert.ok(plan.ok, `${key}: source plan fits`);
    const prompt = buildPrompt({
      lang, mode: 'research', topic,
      context: [timeframe, framing, plan.sectionText, plan.freeText].filter(Boolean).join('\n\n'),
      evidenceAccess: access, hasCaseSources: false,
    });
    const actual = Buffer.from(prompt, 'utf8');
    const expected = Buffer.from(goldens[key], 'utf8');
    assert.ok(actual.equals(expected), `${key}: Node prompt differs from browser golden (${actual.length} vs ${expected.length} UTF-8 bytes)`);
    if (lens === 'biopolitical') {
      const accessLabel = { ar: 'وضع الوصول إلى الأدلة:', en: 'Evidence-access mode:', fr: 'Mode d’accès aux preuves :' }[lang];
      const depthLabel = { ar: 'العمق:', en: 'Depth:', fr: 'Profondeur :' }[lang];
      assert.ok(prompt.indexOf(depthLabel) >= 0 && prompt.indexOf(accessLabel) > prompt.indexOf(depthLabel), `${key}: access constraints follow depth`);
    }
    bytes += actual.length;
  }
}
assert.deepEqual(Object.keys(goldens).sort(), expectedKeys.sort(), 'matrix covers every browser golden');
const counts = Object.keys(builders).map((lens) => `${expectedKeys.filter((key) => key.startsWith(`${lens}/`)).length} ${lens}`).join(', ');
console.log(`Prompt matrix parity check passed: ${expectedKeys.length} combinations (${counts}), ${bytes} UTF-8 bytes equal to browser Copy goldens (${(performance.now() - started).toFixed(1)} ms).`);

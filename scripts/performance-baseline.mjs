import os from 'node:os';
import fs from 'node:fs/promises';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { performance } from 'node:perf_hooks';

// Recorded observational budgets, never CI gates. Size is a workload, not an app limit.
const BUDGETS = { shellMs: 3000, fontMs: 3000, longTaskMs: 200, heapMiB: 64, importMs: 1000 };
const REPEATS = 5;
const MAX_CASE_BYTES = 1024 * 1024;
const HARD_CAP_MS = 15000;
const withCap = (promise, label) => Promise.race([promise, new Promise((_, reject) => setTimeout(() => reject(new Error(`${label} exceeded hard cap ${HARD_CAP_MS}ms`)), HARD_CAP_MS).unref())]);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

if (!isMainThread) {
  await import(new URL('../src/json-parser.js', import.meta.url));
  const start = performance.now();
  try {
    const parsed = globalThis.Jarbou3iJson.extractJson(workerData);
    parentPort.postMessage({ ms: performance.now() - start, outcome: parsed?.value ? 'handled' : 'rejected' });
  } catch {
    parentPort.postMessage({ ms: performance.now() - start, outcome: 'rejected' });
  }
} else {
  const stats = values => {
    const sorted = [...values].sort((a, b) => a - b);
    return { median: sorted[Math.floor(sorted.length / 2)], p95: sorted[Math.ceil(sorted.length * .95) - 1] };
  };
  function report(name, values, budget, detail = '') {
    const s = stats(values);
    console.log(`${name}: median=${s.median.toFixed(2)} p95=${s.p95.toFixed(2)} budget=${budget} ${s.p95 <= budget ? 'PASS' : 'WARN budget exceeded'} ${detail}`);
  }
  async function trial(input) {
    const worker = new Worker(new URL(import.meta.url), { workerData: input });
    try {
      return await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error(`Import exceeded hard cap ${HARD_CAP_MS}ms`)), HARD_CAP_MS);
        worker.once('message', result => { clearTimeout(timer); resolve(result); });
        worker.once('error', error => { clearTimeout(timer); reject(error); });
        worker.once('exit', code => { if (code) { clearTimeout(timer); reject(new Error(`Worker crashed: ${code}`)); } });
      });
    } finally { await worker.terminate(); }
  }
  let server, browser;
  try {
    console.log(`Environment: node=${process.version} OS=${os.type()} ${os.release()} ${os.arch()} CPU=${os.cpus()[0]?.model}`);
    console.log(`Method: ${REPEATS} trials; nearest-rank p95 (equals the maximum while trials < 20); budgets=${JSON.stringify(BUDGETS)} hardCapMs=${HARD_CAP_MS}`);
    if (process.argv.includes('--startup')) {
      const { chromium } = await import('@playwright/test');
      const probe = net.createServer();
      await new Promise(resolve => probe.listen(0, '127.0.0.1', resolve));
      const port = probe.address().port;
      await new Promise(resolve => probe.close(resolve));
      server = spawn(process.execPath, ['scripts/static-server.mjs'], { cwd: ROOT, env: { ...process.env, HOST: '127.0.0.1', PORT: String(port) }, stdio: 'ignore', windowsHide: true });
      server.on('error', error => console.error(error));
      const url = `http://127.0.0.1:${port}`;
      let ready = false;
      for (let i = 0; i < 100; i++) {
        try { if ((await fetch(url)).ok) { ready = true; break; } } catch {}
        await new Promise(resolve => setTimeout(resolve, 100));
      }
      if (!ready) throw new Error('Static server did not start');
      browser = await chromium.launch({ timeout: HARD_CAP_MS });
      console.log(`Browser: Chromium ${browser.version()}`);
      console.log('Startup: fresh contexts, Arabic default; shell=visible enabled language control + two animation frames; fonts=Arabic Readex Pro load from navigation; heap=CDP Runtime.getHeapUsage (main page isolate only) after fonts; one discarded warm-up run first; long tasks through font readiness.');
      const rows = [];
      for (let i = -1; i < REPEATS; i++) { // i = -1 is a discarded warm-up run (cold browser start)
        const context = await browser.newContext({ locale: "ar" });
        try {
          const page = await context.newPage();
          page.setDefaultTimeout(HARD_CAP_MS);
          await page.addInitScript(() => {
            window.__tasks = [];
            new PerformanceObserver(list => window.__tasks.push(...list.getEntries().map(e => e.duration))).observe({ type: 'longtask', buffered: true });
          });
          await page.goto(url, { waitUntil: 'domcontentloaded', timeout: HARD_CAP_MS });
          await page.locator('#langAr').waitFor({ state: 'visible' });
          await page.waitForFunction(() => !document.querySelector('#langAr').disabled);
          const shellMs = await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve(performance.now())))));
          const data = await withCap(page.evaluate(async () => {
            await document.fonts.load('16px "Readex Pro"', 'العربية');
            await document.fonts.ready;
            return { fontMs: performance.now(), longTaskMs: window.__tasks.reduce((a, b) => a + b, 0), tasks: window.__tasks.length };
          }), 'font readiness');
          const session = await context.newCDPSession(page);
          const heap = await session.send('Runtime.getHeapUsage');
          if (i >= 0) rows.push({ shellMs, ...data, heapMiB: heap.usedSize / 1024 / 1024 });
        } finally { await context.close(); }
      }
      for (const key of ['shellMs', 'fontMs', 'longTaskMs', 'heapMiB']) report(key, rows.map(r => r[key]), BUDGETS[key]);
      console.log(`Long task counts: ${rows.map(r => r.tasks).join(', ')}`);
    }
    if (process.argv.includes('--imports')) {
      const fixture = JSON.parse(await fs.readFile(path.join(ROOT, 'fixtures/sample-analysis-ar.json'), 'utf8'));
      const base = JSON.stringify(fixture);
      // JSON trailing whitespace preserves the canonical document at exactly the workload boundary.
      if (Buffer.byteLength(base) > MAX_CASE_BYTES) throw new Error('Fixture exceeds workload boundary');
      const cases = {
        'valid canonical max workload': base + ' '.repeat(MAX_CASE_BYTES - Buffer.byteLength(base)),
        oversized: ' '.repeat(MAX_CASE_BYTES * 2) + base,
        'deep nesting': '['.repeat(20000) + '0' + ']'.repeat(20000),
        'huge string': JSON.stringify({ subject: 'x'.repeat(MAX_CASE_BYTES) }),
        malformed: '{"subject":' + '['.repeat(20000) + '!',
      };
      console.log(`Imports: NOTE the app has no size or nesting limit, so oversized and deep cases only time the parser and are not proof of bounded input; actual app extraction API in isolated workers; excludes worker boot/input transfer; canonical fixture padded to ${MAX_CASE_BYTES} bytes; handled includes parsed noncanonical inputs (schema validation is outside this measurement).`);
      for (const [name, input] of Object.entries(cases)) {
        const rows = [];
        for (let i = 0; i < REPEATS; i++) rows.push(await trial(input));
        report(name, rows.map(r => r.ms), BUDGETS.importMs, `bytes=${Buffer.byteLength(input)} outcomes=${rows.map(r => r.outcome).join(',')}`);
        if (name.startsWith('valid') && rows.some(r => r.outcome !== 'handled')) console.warn('WARN canonical case rejected');
      }
    }
  } catch (error) {
    console.error(`Baseline crashed: ${error.stack}`);
    process.exitCode = 1;
  } finally {
    await browser?.close();
    if (server && server.exitCode === null) server.kill();
  }
}


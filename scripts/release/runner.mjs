import { mkdirSync, readFileSync, writeFileSync, rmSync, statSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { verifyPolicy } from './verify-policy.mjs';
import { cut } from './cut.mjs';
import { tag } from './tag.mjs';
import { backMerge } from './back-merge.mjs';
import { Sandbox } from './sandbox.mjs';

export function authorize(adapter, pr, now = Date.now()) {
  const policy = verifyPolicy(adapter.state.policy);
  if (pr.base !== 'main' && pr.base !== 'develop') throw new Error('REFUSED: changed base');
  if (adapter.ref(pr.head) !== pr.headSha || adapter.ref(pr.base) !== pr.baseSha) throw new Error('REFUSED: changed base/head');
  if (pr.unresolved !== 0) throw new Error('REFUSED: unresolved conversations');
  if (!policy.requiredChecks.every(name => pr.checks.some(c => c.name === name && c.conclusion === 'success' && c.headSha === pr.headSha && c.baseSha === pr.baseSha))) throw new Error('REFUSED: strict checks missing/stale');
  if (pr.base === 'main') {
    const reviews = pr.reviews.filter(r => r.author === policy.owner);
    if (reviews.some(r => !Number.isFinite(Date.parse(r.submittedAt)))) throw new Error('REFUSED: invalid owner approval timestamp');
    const review = reviews.sort((a, b) => Date.parse(a.submittedAt) - Date.parse(b.submittedAt)).at(-1);
    const age = now - Date.parse(review?.submittedAt);
    if (review?.state !== 'APPROVED' || review.version !== adapter.version || review.headSha !== pr.headSha || review.baseSha !== pr.baseSha || !Number.isFinite(age) || age < 0 || age > 7 * 864e5) throw new Error('REFUSED: dated owner approval denied/stale');
  }
}

function acquireLock(lock) {
  try { mkdirSync(lock); }
  catch (error) {
    if (error.code !== 'EEXIST') throw error;
    let previous;
    try { previous = JSON.parse(readFileSync(join(lock, 'owner.json'), 'utf8')); } catch { /* incomplete acquisition: use directory age */ }
    let dead = false;
    if (Number.isInteger(previous?.pid) && previous.pid > 0) {
      try { process.kill(previous.pid, 0); } catch (error) { dead = error.code === 'ESRCH'; }
    }
    const timestamp = Number.isFinite(previous?.timestamp) ? previous.timestamp : statSync(lock).mtimeMs;
    const expired = Date.now() - timestamp > 10 * 60 * 1000;
    if (!dead && !expired) throw new Error('REFUSED: release lock held');
    rmSync(lock, { recursive: true });
    mkdirSync(lock);
  }
  const owner = JSON.stringify({ pid: process.pid, timestamp: Date.now(), token: randomUUID() });
  writeFileSync(join(lock, 'owner.json'), owner);
  return owner;
}

// checkpoint is an observation/fault seam for offline crash/race tests only.
export function runRelease(adapter, version, { checkpoint = () => {} } = {}) {
  if (!(adapter instanceof Sandbox)) throw new Error('REFUSED: only offline sandbox transport is built');
  if (!/^\d+\.\d+\.\d+(?:-[0-9a-z]+(?:\.[0-9a-z]+)*)?$/.test(version)) throw new Error('REFUSED: invalid version');
  const lock = join(adapter.repo, '.git', 'release-runner.lock');
  const owner = acquireLock(lock);
  adapter.version = version;
  try {
    verifyPolicy(adapter.state.policy);
    let pr = adapter.state.prs.find(p => p.head === `release/${version}`) ?? cut(adapter, version);
    if (pr.base !== 'main' || pr.head !== `release/${version}` || adapter.ref(pr.head) !== pr.headSha) throw new Error('REFUSED: changed base/head');
    if (pr.state === 'CLOSED') throw new Error('REFUSED: release PR closed without merging');
    if (pr.state === 'OPEN') {
      authorize(adapter, pr);
      checkpoint('authorized');
      const number = pr.number;
      adapter.reload();
      pr = adapter.state.prs.find(p => p.number === number);
      if (pr?.base !== 'main' || pr.head !== `release/${version}`) throw new Error('REFUSED: changed base/head');
      if (pr.state !== 'OPEN') throw new Error('REFUSED: release PR state changed');
      // Validate freshly loaded reviews, checks and policy, plus current Git refs.
      authorize(adapter, pr);
      adapter.merge(pr);
      checkpoint('merged');
    } else adapter.recover(pr, p => authorize(adapter, p));
    if (pr.state !== 'MERGED' || !adapter.ancestor(pr.headSha, pr.mergeSha) || !adapter.ancestor(pr.mergeSha, adapter.ref('main'))) throw new Error('REFUSED: invalid merge provenance');
    tag(adapter, version, pr.mergeSha);
    checkpoint('tagged');
    const back = adapter.state.prs.find(p => p.head === `chore/back-merge-${version}`);
    if (back) adapter.recover(back, p => authorize(adapter, p));
    backMerge(adapter, version, pr.mergeSha, p => { if (p.state === 'OPEN') authorize(adapter, p); });
    checkpoint('back-merged');
    return { tag: `v${version}`, sha: pr.mergeSha };
  } finally {
    // A stale holder must never remove a replacement process's lock.
    try {
      if (readFileSync(join(lock, 'owner.json'), 'utf8') === owner) rmSync(lock, { recursive: true });
    } catch (error) { if (error.code !== 'ENOENT') throw error; }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    if (process.argv.length !== 6 || process.argv[2] !== '--sandbox' || process.argv[4] !== '--version') throw new Error('usage: node scripts/release/runner.mjs --sandbox <temp-repo> --version <version>; hosted execution is disabled');
    console.log(JSON.stringify(runRelease(new Sandbox(process.argv[3]), process.argv[5])));
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}

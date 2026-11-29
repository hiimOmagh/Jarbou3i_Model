import { mkdirSync, rmdirSync } from 'node:fs';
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
    const review = reviews.at(-1);
    const age = now - Date.parse(review?.submittedAt);
    if (review?.state !== 'APPROVED' || review.version !== adapter.version || review.headSha !== pr.headSha || review.baseSha !== pr.baseSha || !Number.isFinite(age) || age < 0 || age > 7 * 864e5) throw new Error('REFUSED: dated owner approval denied/stale');
  }
}

// checkpoint is an observation/fault seam for offline crash/race tests only.
export function runRelease(adapter, version, { checkpoint = () => {} } = {}) {
  if (!(adapter instanceof Sandbox)) throw new Error('REFUSED: only offline sandbox transport is built');
  if (!/^\d+\.\d+\.\d+(?:-[a-z0-9.]+)?$/.test(version)) throw new Error('REFUSED: invalid version');
  const lock = join(adapter.repo, '.git', 'release-runner.lock');
  mkdirSync(lock); // concurrent invocations fail closed
  adapter.version = version;
  try {
    verifyPolicy(adapter.state.policy);
    const pr = adapter.state.prs.find(p => p.head === `release/${version}`) ?? cut(adapter, version);
    if (pr.base !== 'main' || pr.head !== `release/${version}` || adapter.ref(pr.head) !== pr.headSha) throw new Error('REFUSED: changed base/head');
    if (pr.state === 'CLOSED') throw new Error('REFUSED: release PR closed without merging');
    if (pr.state === 'OPEN') {
      authorize(adapter, pr);
      checkpoint('authorized');
      if (pr.base !== 'main') throw new Error('REFUSED: changed base');
      authorize(adapter, pr); // re-read policy, head, base, reviews and checks before merge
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
  } finally { rmdirSync(lock); }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    if (process.argv.length !== 6 || process.argv[2] !== '--sandbox' || process.argv[4] !== '--version') throw new Error('usage: node scripts/release/runner.mjs --sandbox <temp-repo> --version <version>; hosted execution is disabled');
    console.log(JSON.stringify(runRelease(new Sandbox(process.argv[3]), process.argv[5])));
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}

import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, cpSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Sandbox } from '../scripts/release/sandbox.mjs';
import { runRelease } from '../scripts/release/runner.mjs';
import { cut } from '../scripts/release/cut.mjs';
import { verifyPolicy } from '../scripts/release/verify-policy.mjs';

assert(process.argv.includes('--sandbox'), 'use --sandbox; hosted execution is not enabled');
assert(existsSync(new URL('../scripts/release/runner.mjs', import.meta.url)), 'portable release runner must exist');

const fixture = JSON.parse(readFileSync(new URL('./fixtures/release-policy.json', import.meta.url), 'utf8'));
const version = '1.2.3';
const runner = fileURLToPath(new URL('../scripts/release/runner.mjs', import.meta.url));
const now = new Date().toISOString();
const roots = [];
function setup() {
  const repo = mkdtempSync(join(tmpdir(), 'release-runner-')); roots.push(repo);
  // All git mutations below target a newly created, remote-free temporary repo.
  const git = (...args) => execFileSync('git', ['-c', 'core.hooksPath=/dev/null', '-c', 'commit.gpgsign=false', ...args], {
    cwd: repo, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, GIT_CONFIG_GLOBAL: process.platform === 'win32' ? 'NUL' : '/dev/null', GIT_CONFIG_NOSYSTEM: '1' }
  }).trim();
  git('init', '-q', '-b', 'main');
  git('config', 'user.name', 'Sandbox fixture'); git('config', 'user.email', 'fixture@example.invalid');
  writeFileSync(join(repo, 'CHANGELOG.md'), '# Changelog\n\n## v1.2.3\n\nInitial notes.\n');
  git('add', '.'); git('commit', '-qm', 'initial');
  git('branch', 'develop'); git('switch', '-q', 'develop');
  writeFileSync(join(repo, 'CHANGELOG.md'), '# Changelog\n\n## Unreleased\n\nNot release notes.\n\n## v1.2.3\n\nVerified release notes.\n\n## v1.2.2\n\nOld notes.\n');
  git('add', '.'); git('commit', '-qm', 'candidate');
  const file = join(repo, '.git', 'release-sandbox.json');
  writeFileSync(file, JSON.stringify({ kind: 'release-runner-offline-sandbox-v1', policy: structuredClone(fixture), prs: [], releases: {} }));
  const a = new Sandbox(repo);
  const pr = cut(a, version);
  green(a, pr);
  pr.reviews = [{ author: 'fixture-owner', state: 'APPROVED', version, headSha: pr.headSha, baseSha: pr.baseSha, submittedAt: now }];
  a.save();
  return { a, pr, git, repo };
}
function green(a, pr) {
  pr.checks = fixture.policy.requiredChecks.map(name => ({ name, conclusion: 'success', headSha: pr.headSha, baseSha: pr.baseSha }));
  a.save();
}
function denied(change, pattern) {
  const s = setup();
  const before = s.git('show-ref');
  change(s);
  assert.throws(() => runRelease(s.a, version), pattern);
  assert.equal(s.git('show-ref'), before, 'denied release must not mutate git refs');
  assert.deepEqual(s.a.state.releases, {});
}
function finish(a) {
  // First run opens the integration PR and stops for its independently supplied CI.
  assert.throws(() => runRelease(a, version), /strict checks/);
  const back = a.state.prs.find(p => p.base === 'develop');
  green(a, back);
  return runRelease(new Sandbox(a.repo), version);
}

function pendingMerge() {
  const s = setup();
  const realGit = s.a.git.bind(s.a);
  s.a.git = (...args) => {
    if (args[0] === 'update-ref' && args[1] === 'refs/heads/main') throw new Error('stop at MERGING');
    return realGit(...args);
  };
  assert.throws(() => runRelease(s.a, version), /stop at MERGING/);
  return { ...s, a: new Sandbox(s.repo) };
}
const regressions = {
  'resume-dismissed'() {
    const s = pendingMerge();
    const before = s.git('show-ref');
    s.a.state.prs[0].reviews[0].state = 'DISMISSED'; s.a.save();
    assert.throws(() => runRelease(new Sandbox(s.repo), version), /REFUSED:.*approval/);
    assert.equal(s.git('show-ref'), before);
  },
  'reload-evidence'() {
    for (const field of ['reviews', 'checks', 'policy']) {
      const s = setup(); const before = s.git('show-ref');
      assert.throws(() => runRelease(s.a, version, { checkpoint(stage) {
        if (stage !== 'authorized') return;
        const disk = new Sandbox(s.repo);
        if (field === 'reviews') disk.state.prs[0].reviews[0].state = 'DISMISSED';
        if (field === 'checks') disk.state.prs[0].checks[0].conclusion = 'failure';
        if (field === 'policy') disk.state.policy.observed.main.strict = false;
        disk.save();
      } }), field === 'reviews' ? /REFUSED:.*approval/ : field === 'checks' ? /REFUSED:.*checks/ : /REFUSED:.*strict/);
      assert.equal(s.git('show-ref'), before);
    }
  },
  'default-fixture'() {
    const cli = fileURLToPath(new URL('../scripts/release/verify-policy.mjs', import.meta.url));
    const result = spawnSync(process.execPath, [cli], { cwd: tmpdir(), encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /PASS fixture policy/);
    const override = spawnSync(process.execPath, [cli, '--fixture', fileURLToPath(new URL('./fixtures/release-policy.json', import.meta.url))], { encoding: 'utf8' });
    assert.equal(override.status, 0, override.stderr);
  },
  'sigkill-lock'() {
    const s = setup();
    const moduleUrl = new URL('../scripts/release/runner.mjs', import.meta.url).href;
    const sandboxUrl = new URL('../scripts/release/sandbox.mjs', import.meta.url).href;
    const marker = join(s.repo, '.git', 'sigkill-checkpoint');
    const script = `import {writeFileSync} from 'node:fs'; import {runRelease} from ${JSON.stringify(moduleUrl)}; import {Sandbox} from ${JSON.stringify(sandboxUrl)}; runRelease(new Sandbox(${JSON.stringify(s.repo)}), '1.2.3', {checkpoint(stage) {if (stage === 'authorized') {writeFileSync(${JSON.stringify(marker)}, String(process.pid)); process.kill(process.pid, 'SIGKILL');}}});`;
    const child = spawnSync(process.execPath, ['--input-type=module', '--eval', script], { encoding: 'utf8', timeout: 30000 });
    assert.ifError(child.error);
    assert(child.signal === 'SIGKILL' || (process.platform === 'win32' && child.status === 1), child.stderr);
    assert(existsSync(marker), 'child reached the SIGKILL checkpoint');
    const lock = join(s.repo, '.git', 'release-runner.lock');
    assert(existsSync(lock), 'SIGKILL leaves the lock behind');
    const owner = JSON.parse(readFileSync(join(lock, 'owner.json'), 'utf8'));
    assert(Number.isInteger(owner.pid) && owner.pid > 0);
    assert.equal(owner.pid, Number(readFileSync(marker, 'utf8')));
    assert(Number.isFinite(owner.timestamp) && Math.abs(Date.now() - owner.timestamp) < 60000);
    assert.throws(() => runRelease(new Sandbox(s.repo), version), /REFUSED: strict checks/);
    assert(!existsSync(lock));
    assert.equal(new Sandbox(s.repo).state.prs[0].state, 'MERGED');
  },
  'expired-lock'() {
    const s = setup(); const lock = join(s.repo, '.git', 'release-runner.lock');
    mkdirSync(lock);
    writeFileSync(join(lock, 'owner.json'), JSON.stringify({ pid: process.pid, timestamp: Date.now() - 600001 }));
    assert.throws(() => runRelease(s.a, version), /REFUSED: strict checks/);
    assert(!existsSync(lock));
  },
  'active-lock'() {
    const s = setup(); const lock = join(s.repo, '.git', 'release-runner.lock');
    mkdirSync(lock);
    writeFileSync(join(lock, 'owner.json'), JSON.stringify({ pid: process.pid, timestamp: Date.now() }));
    const before = s.git('show-ref');
    assert.throws(() => runRelease(s.a, version), /REFUSED: release lock held/);
    assert.equal(s.git('show-ref'), before);
    assert(existsSync(lock));
  },
  'merge-ancestry'() {
    const s = setup();
    const divergent = s.git('commit-tree', `${s.pr.headSha}^{tree}`, '-p', s.pr.baseSha, '-m', 'divergent main');
    s.git('update-ref', 'refs/heads/main', divergent);
    s.pr.baseSha = divergent; s.pr.reviews[0].baseSha = divergent; green(s.a, s.pr);
    const before = s.git('show-ref');
    assert.throws(() => runRelease(s.a, version), /REFUSED:.*ancestor/);
    assert.equal(s.git('show-ref'), before);
  },
  'resume-parents'() {
    const s = pendingMerge(); const pr = s.a.state.prs[0];
    pr.mergeSha = s.git('commit-tree', `${pr.headSha}^{tree}`, '-p', pr.headSha, '-p', pr.baseSha, '-m', 'wrong parents');
    s.a.save(); const before = s.git('show-ref');
    assert.throws(() => runRelease(new Sandbox(s.repo), version), /REFUSED:.*merge commit provenance/);
    assert.equal(s.git('show-ref'), before);
  },
  'resume-tree'() {
    const s = pendingMerge(); const pr = s.a.state.prs[0];
    pr.mergeSha = s.git('commit-tree', `${pr.baseSha}^{tree}`, '-p', pr.baseSha, '-p', pr.headSha, '-m', 'wrong tree');
    s.a.save(); const before = s.git('show-ref');
    assert.throws(() => runRelease(new Sandbox(s.repo), version), /REFUSED:.*merge commit provenance/);
    assert.equal(s.git('show-ref'), before);
  },
  'git-environment'() {
    const s = setup();
    for (const [key, value] of [['GIT_DIR', join(s.repo, 'not-a-git-dir')], ['GIT_WORK_TREE', tmpdir()], ['GIT_CONFIG_COUNT', 'invalid']]) {
      const previous = process.env[key]; process.env[key] = value;
      try {
        assert.doesNotThrow(() => {
          const fresh = new Sandbox(s.repo);
          assert.equal(fresh.git('rev-parse', '--show-toplevel').replaceAll('\\', '/'), s.repo.replaceAll('\\', '/'));
        });
      } finally { if (previous === undefined) delete process.env[key]; else process.env[key] = previous; }
    }
  },
  'review-time'() {
    const s = setup(); const before = s.git('show-ref');
    s.pr.reviews = [
      { ...s.pr.reviews[0], state: 'DISMISSED', submittedAt: now },
      { ...s.pr.reviews[0], submittedAt: new Date(Date.now() - 60000).toISOString() }
    ]; s.a.save();
    assert.throws(() => runRelease(s.a, version), /REFUSED:.*approval/);
    assert.equal(s.git('show-ref'), before);
  },
  'prerelease'() {
    const s = setup();
    for (const bad of ['1.2.3-.', '1.2.3-alpha.', '1.2.3-.alpha', '1.2.3-alpha..1']) {
      assert.throws(() => runRelease(s.a, bad), /REFUSED: invalid version/);
    }
    // A valid prerelease advances to the checks gate, rather than format refusal.
    assert.throws(() => runRelease(s.a, '1.2.3-alpha.1'), /REFUSED: strict checks/);
  }
};

function mutationProof() {
  const mutations = [
    ['resume-dismissed', 'sandbox.mjs', '      authorize(pr);', '      // authorization removed'],
    ['reload-evidence', 'runner.mjs', '      adapter.reload();', '      // reload removed'],
    ['default-fixture', 'verify-policy.mjs', 'process.argv.length === 2', 'false'],
    ['sigkill-lock', 'runner.mjs', '!dead && !expired', '!expired'],
    ['expired-lock', 'runner.mjs', '!dead && !expired', '!dead'],
    ['active-lock', 'runner.mjs', "if (!dead && !expired) throw new Error('REFUSED: release lock held');", '// active lock guard removed'],
    ['merge-ancestry', 'sandbox.mjs', "if (!this.ancestor(pr.baseSha, pr.headSha)) throw new Error('REFUSED: base must be ancestor of head');", '// ancestry guard removed'],
    ['resume-parents', 'sandbox.mjs', "parents !== `${pr.baseSha} ${pr.headSha}`", 'false'],
    ['resume-tree', 'sandbox.mjs', "tree !== this.git('rev-parse', `${pr.headSha}^{tree}`)", 'false'],
    ['git-environment', 'sandbox.mjs', "!/^GIT_/i.test(key) || /^GIT_(AUTHOR|COMMITTER)_/i.test(key)", 'true'],
    ['review-time', 'runner.mjs', '.sort((a, b) => Date.parse(a.submittedAt) - Date.parse(b.submittedAt))', ''],
    ['prerelease', 'runner.mjs', '(?:-[0-9a-z]+(?:\\.[0-9a-z]+)*)?', '(?:-[a-z0-9.]+)?']
  ];
  const scratch = mkdtempSync(join(tmpdir(), 'release-mutations-'));
  try {
    mkdirSync(join(scratch, 'scripts')); mkdirSync(join(scratch, 'tests', 'fixtures'), { recursive: true });
    cpSync(new URL('../scripts/release/', import.meta.url), join(scratch, 'scripts', 'release'), { recursive: true });
    cpSync(fileURLToPath(import.meta.url), join(scratch, 'tests', 'release-runner-check.mjs'));
    cpSync(new URL('./fixtures/release-policy.json', import.meta.url), join(scratch, 'tests', 'fixtures', 'release-policy.json'));
    for (const [name, file, guard, replacement] of mutations) {
      const path = join(scratch, 'scripts', 'release', file); const source = readFileSync(path, 'utf8');
      assert(source.includes(guard), `mutation guard exists: ${name}`);
      writeFileSync(path, source.replace(guard, replacement));
      try {
        const result = spawnSync(process.execPath, [join(scratch, 'tests', 'release-runner-check.mjs'), '--sandbox', '--case', name], { cwd: scratch, encoding: 'utf8', timeout: 60000 });
        assert.notEqual(result.status, 0, `surviving mutant: ${name}`);
        assert.match(result.stderr, /AssertionError/, `mutation must fail an assertion: ${name}: ${result.stderr}`);
        console.log(`PASS mutation ${name}: removed guard -> assertion failure in external scratch copy`);
      } finally { writeFileSync(path, source); }
    }
  } finally {
    assert(scratch.startsWith(join(tmpdir(), 'release-mutations-')));
    rmSync(scratch, { recursive: true, force: true });
  }
}

try {
  const selected = process.argv.includes('--case') ? process.argv[process.argv.indexOf('--case') + 1] : null;
  if (selected) assert(Object.hasOwn(regressions, selected), 'known regression case');
  for (const [name, test] of Object.entries(regressions)) {
    if (!selected || selected === name) { test(); console.log(`PASS regression ${name}`); }
  }
  if (process.argv.includes('--mutations')) mutationProof();
  if (!selected) {
  denied(({ pr }) => { pr.reviews = []; }, /approval/);
  denied(({ pr }) => { pr.reviews[0].state = 'CHANGES_REQUESTED'; }, /approval/);
  denied(({ pr }) => { pr.reviews[0].author = 'someone-else'; }, /approval/);
  console.log('PASS denied approval: absent, declined and non-owner reviews leave refs untouched');

  for (const change of [
    p => { p.reviews[0].submittedAt = '2000-01-01T00:00:00Z'; },
    p => { p.reviews[0].headSha = 'a'.repeat(40); },
    p => { p.reviews[0].version = '1.2.4'; },
    p => { p.reviews[0].state = 'DISMISSED'; },
    p => { p.reviews.push({ ...p.reviews[0], state: 'CHANGES_REQUESTED' }); }
  ]) denied(({ pr }) => change(pr), /approval/);
  console.log('PASS stale approval: expiry, changed SHA/version, dismissal and later denial refuse');

  denied(({ pr }) => { pr.base = 'develop'; }, /changed base/);
  const race = setup();
  const mainBefore = race.git('rev-parse', 'main');
  assert.throws(() => runRelease(race.a, version, { checkpoint(stage) {
    if (stage === 'authorized') race.git('update-ref', 'refs/heads/main', race.pr.headSha);
  } }), /changed base/);
  assert.equal(race.a.ref('main'), race.pr.headSha); // only the injected race changed it
  assert.notEqual(mainBefore, race.a.ref('main'));
  assert.equal(race.pr.state, 'OPEN');
  assert.equal(race.a.ref('refs/tags/v1.2.3', true), null);
  const retarget = setup();
  assert.throws(() => runRelease(retarget.a, version, { checkpoint(stage) {
    if (stage === 'authorized') { retarget.pr.base = 'develop'; retarget.a.save(); }
  } }), /changed base/);
  assert.equal(retarget.pr.state, 'OPEN');
  console.log('PASS changed base: retarget and moved main tip refuse before merge/tag');

  denied(({ pr }) => { pr.checks[0].conclusion = 'failure'; }, /checks/);
  denied(({ pr }) => { pr.checks[0].baseSha = 'b'.repeat(40); }, /checks/);
  denied(({ pr }) => { pr.unresolved = 1; }, /conversations/);
  for (const branch of ['main', 'develop']) {
    for (const field of ['strict', 'enforced', 'dismissStaleApprovals', 'resolvedConversations', 'enforceAdmins']) {
      const bad = structuredClone(fixture); bad.observed[branch][field] = false;
      assert.throws(() => verifyPolicy(bad), /REFUSED/);
    }
    const bad = structuredClone(fixture); bad.observed[branch].requiredChecks = [];
    assert.throws(() => verifyPolicy(bad), /REFUSED/);
    denied(({ a }) => { a.state.policy.observed[branch].strict = false; }, /REFUSED/);
  }
  for (const change of [
    x => { x.observed.main.approvals = 0; },
    x => { x.observed.main.requiredOwner = 'other'; },
    x => { x.observed.main.bypassActors = ['admin']; },
    x => { delete x.observed; }
  ]) { const bad = structuredClone(fixture); change(bad); assert.throws(() => verifyPolicy(bad), /REFUSED/); }
  console.log('PASS policy enforcement: both branches fail closed; checks and conversations gate mutations');

  const s = setup();
  const beforeCut = s.git('show-ref');
  cut(s.a, version); cut(s.a, version);
  assert.equal(s.git('show-ref'), beforeCut); assert.equal(s.a.state.prs.length, 1);
  const result = finish(s.a);
  const completed = new Sandbox(s.repo);
  const refs = s.git('show-ref'); const state = readFileSync(completed.file, 'utf8');
  const cli = spawnSync(process.execPath, [runner, '--sandbox', s.repo, '--version', version], { encoding: 'utf8' });
  assert.equal(cli.status, 0, cli.stderr);
  runRelease(new Sandbox(s.repo), version);
  assert.equal(s.git('show-ref'), refs); assert.equal(readFileSync(completed.file, 'utf8'), state);
  assert.equal(completed.state.prs.length, 2); assert.equal(Object.keys(completed.state.releases).length, 1);
  assert(completed.ancestor(result.sha, completed.ref('develop')));
  assert.equal(s.git('branch', '--show-current'), 'develop');
  console.log('PASS duplicate events: cut/PR/tag/release/back-merge reused, refs and state unchanged');

  for (const stop of ['merged', 'tagged', 'back-merged']) {
    const t = setup();
    const interrupt = stage => { if (stage === stop) throw new Error('interrupted'); };
    if (stop === 'back-merged') {
      assert.throws(() => runRelease(t.a, version), /checks/);
      green(t.a, t.a.state.prs.find(p => p.base === 'develop'));
    }
    assert.throws(() => runRelease(t.a, version, { checkpoint: interrupt }), /interrupted/);
    const fresh = new Sandbox(t.repo);
    const back = fresh.state.prs.find(p => p.base === 'develop');
    if (!back) assert.throws(() => runRelease(fresh, version), /checks/);
    green(fresh, fresh.state.prs.find(p => p.base === 'develop'));
    runRelease(new Sandbox(t.repo), version);
    const resumed = new Sandbox(t.repo);
    assert.equal(resumed.state.prs.length, 2);
    assert.equal(resumed.ref('refs/tags/v1.2.3'), resumed.state.prs[0].mergeSha);
    assert(resumed.ancestor(resumed.state.prs[0].mergeSha, resumed.ref('develop')));
  }
  console.log('PASS interrupted resume: fresh adapters finish after merge, tag and back-merge without duplicates');

  for (const afterUpdate of [false, true]) {
    const t = setup();
    const realGit = t.a.git.bind(t.a);
    t.a.git = (...args) => {
      if (args[0] === 'update-ref' && args[1] === 'refs/heads/main') {
        if (afterUpdate) realGit(...args);
        throw new Error('interrupted ref update');
      }
      return realGit(...args);
    };
    assert.throws(() => runRelease(t.a, version), /interrupted ref update/);
    assert.equal(new Sandbox(t.repo).state.prs[0].state, 'MERGING');
    const fresh = new Sandbox(t.repo);
    assert.throws(() => runRelease(fresh, version), /checks/);
    green(fresh, fresh.state.prs.find(p => p.base === 'develop'));
    runRelease(new Sandbox(t.repo), version);
    assert.equal(new Sandbox(t.repo).state.prs.length, 2);
  }
  console.log('PASS atomic recovery: interrupted before/after git ref update resumes the journaled merge');

  assert.equal(completed.ref('refs/tags/v1.2.3'), result.sha);
  assert.equal(completed.state.releases['v1.2.3'].notes, 'Verified release notes.');
  writeFileSync(join(s.repo, 'CHANGELOG.md'), 'working tree tampering');
  runRelease(new Sandbox(s.repo), version);
  assert.equal(new Sandbox(s.repo).state.releases['v1.2.3'].notes, 'Verified release notes.');
  const wrong = setup(); wrong.git('tag', 'v1.2.3', 'main');
  let reads = 0; const blob = wrong.a.blob.bind(wrong.a);
  wrong.a.blob = (...args) => { reads++; return blob(...args); };
  assert.throws(() => runRelease(wrong.a, version), /tag points/);
  assert.equal(reads, 0, 'tag mismatch must be rejected before reading notes');
  assert.deepEqual(wrong.a.state.releases, {});
  completed.state.releases['v1.2.3'].notes = 'forged notes'; completed.save();
  assert.throws(() => runRelease(new Sandbox(s.repo), version), /provenance/);
  console.log('PASS tag/notes provenance: verified merge SHA, tagged CHANGELOG only, conflicting tag/release rejected');

  const noMode = spawnSync(process.execPath, [runner], { encoding: 'utf8' });
  assert.notEqual(noMode.status, 0);
  assert.throws(() => new Sandbox(resolve('.')), /temporary directory/);
  const remote = setup(); remote.git('remote', 'add', 'origin', 'https://example.invalid/never-contacted');
  assert.throws(() => new Sandbox(remote.repo), /no remotes/);
  console.log('PASS sandbox isolation: temp repositories only, no remotes, no hosted transport or credentials');
  console.log('PASS release runner sandbox: all assertions passed');
  }
} finally {
  for (const root of roots) {
    assert(root.startsWith(join(tmpdir(), 'release-runner-')));
    rmSync(root, { recursive: true, force: true });
  }
}

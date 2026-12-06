import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, renameSync, realpathSync } from 'node:fs';
import { join, relative, isAbsolute } from 'node:path';
import { tmpdir } from 'node:os';

// Deliberately the only transport in this build. No gh, network or credential path.
export class Sandbox {
  constructor(repo) {
    this.repo = realpathSync(repo);
    const rel = relative(realpathSync(tmpdir()), this.repo);
    if (!rel || rel.startsWith('..') || isAbsolute(rel)) throw new Error('REFUSED: sandbox must be a temporary directory');
    if (this.git('rev-parse', '--show-toplevel').replaceAll('\\', '/') !== this.repo.replaceAll('\\', '/')) throw new Error('REFUSED: sandbox root mismatch');
    if (this.git('remote')) throw new Error('REFUSED: sandbox must have no remotes');
    this.file = join(this.repo, '.git', 'release-sandbox.json');
    this.reload();
  }
  reload() {
    this.state = JSON.parse(readFileSync(this.file, 'utf8'));
    if (this.state.kind !== 'release-runner-offline-sandbox-v1') throw new Error('REFUSED: sandbox marker missing');
  }
  git(...args) {
    return execFileSync('git', ['-c', 'core.hooksPath=/dev/null', '-c', 'commit.gpgsign=false', '-c', 'tag.gpgsign=false', ...args], {
      cwd: this.repo, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^GIT_/i.test(key) || /^GIT_(AUTHOR|COMMITTER)_/i.test(key))),
        GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: process.platform === 'win32' ? 'NUL' : '/dev/null',
        GIT_AUTHOR_NAME: 'Sandbox fixture', GIT_AUTHOR_EMAIL: 'fixture@example.invalid',
        GIT_COMMITTER_NAME: 'Sandbox fixture', GIT_COMMITTER_EMAIL: 'fixture@example.invalid' }
    }).trim();
  }
  save() {
    writeFileSync(`${this.file}.tmp`, `${JSON.stringify(this.state, null, 2)}\n`);
    renameSync(`${this.file}.tmp`, this.file);
  }
  ref(name, optional = false) {
    try { return this.git('rev-parse', '--verify', `${name}^{commit}`); }
    catch (error) { if (optional) return null; throw error; }
  }
  ensureRef(name, sha) {
    const old = this.ref(name, true);
    if (old && old !== sha) throw new Error('REFUSED: conflicting branch');
    if (!old) this.git('update-ref', `refs/heads/${name}`, sha, '0'.repeat(40));
  }
  ensurePR(head, base, sha) {
    let pr = this.state.prs.find(p => p.head === head);
    if (pr && (pr.base !== base || pr.headSha !== sha)) throw new Error('REFUSED: PR base/head changed');
    if (!pr) {
      pr = { number: this.state.prs.length + 1, head, base, headSha: sha, baseSha: this.ref(base), state: 'OPEN', reviews: [], checks: [], unresolved: 0 };
      this.state.prs.push(pr); this.save();
    }
    return pr;
  }
  ancestor(a, b) {
    try { this.git('merge-base', '--is-ancestor', a, b); return true; } catch { return false; }
  }
  merge(pr) {
    // CAS checks bind both refs immediately before mutation (no bypass).
    if (this.ref(pr.head) !== pr.headSha || this.ref(pr.base) !== pr.baseSha) throw new Error('REFUSED: changed base/head');
    if (!this.ancestor(pr.baseSha, pr.headSha)) throw new Error('REFUSED: base must be ancestor of head');
    // Recover if the process stopped after update-ref, before saving PR state.
    const mergeSha = this.git('commit-tree', `${pr.headSha}^{tree}`, '-p', pr.baseSha, '-p', pr.headSha, '-m', `Release sandbox PR ${pr.number}`);
    pr.mergeSha = mergeSha;
    pr.state = 'MERGING'; this.save();
    this.git('update-ref', `refs/heads/${pr.base}`, mergeSha, pr.baseSha);
    pr.state = 'MERGED'; this.save();
    return mergeSha;
  }
  recover(pr, authorize) {
    if (pr.state !== 'MERGING') return;
    const parents = this.git('show', '-s', '--format=%P', pr.mergeSha);
    const tree = this.git('show', '-s', '--format=%T', pr.mergeSha);
    if (parents !== `${pr.baseSha} ${pr.headSha}` || tree !== this.git('rev-parse', `${pr.headSha}^{tree}`)) throw new Error('REFUSED: merge commit provenance mismatch');
    const current = this.ref(pr.base);
    if (current === pr.baseSha) {
      authorize(pr);
      this.git('update-ref', `refs/heads/${pr.base}`, pr.mergeSha, pr.baseSha);
    }
    else if (current !== pr.mergeSha) throw new Error('REFUSED: changed base during recovery');
    pr.state = 'MERGED'; this.save();
  }
  createTag(name, sha) { this.git('tag', '-a', name, sha, '-m', `Release ${name.slice(1)}`); }
  blob(sha, path) { return this.git('show', `${sha}:${path}`); }
  ensureRelease(name, sha, notes) {
    const old = this.state.releases[name];
    if (old && (old.sha !== sha || old.notes !== notes)) throw new Error('REFUSED: release provenance mismatch');
    if (!old) { this.state.releases[name] = { sha, notes }; this.save(); }
  }
}

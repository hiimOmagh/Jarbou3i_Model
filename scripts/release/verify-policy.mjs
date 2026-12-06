import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export function verifyPolicy(fixture) {
  const { policy, observed } = fixture ?? {};
  if (policy?.main !== 'main' || policy?.integration !== 'develop' || !policy.owner ||
      !Array.isArray(policy.requiredChecks) || !policy.requiredChecks.length ||
      !policy.requiredChecks.every(x => typeof x === 'string' && x.trim())) {
    throw new Error('REFUSED: incomplete policy description');
  }
  for (const branch of [policy.main, policy.integration]) {
    const rule = observed?.[branch];
    if (rule?.enforced !== true || rule.strict !== true || rule.dismissStaleApprovals !== true ||
        rule.resolvedConversations !== true || rule.enforceAdmins !== true ||
        !Array.isArray(rule.bypassActors) || rule.bypassActors.length !== 0 ||
        !policy.requiredChecks.every(x => rule.requiredChecks?.includes(x))) {
      throw new Error(`REFUSED: strict checks/stale dismissal/conversations/no bypass required on ${branch}`);
    }
  }
  const main = observed[policy.main];
  if (!Number.isInteger(main.approvals) || main.approvals < 1 || main.requiredOwner !== policy.owner) {
    throw new Error('REFUSED: owner approval required on main');
  }
  return policy;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const defaultFixture = process.argv.length === 2;
    if (!defaultFixture && (process.argv.length !== 4 || process.argv[2] !== '--fixture')) {
      throw new Error('usage: node scripts/release/verify-policy.mjs --fixture <policy.json> (offline evidence only)');
    }
    verifyPolicy(JSON.parse(readFileSync(defaultFixture ? new URL('../../tests/fixtures/release-policy.json', import.meta.url) : process.argv[3], 'utf8')));
    console.log('PASS fixture policy: main + develop strict checks, owner approval, stale dismissal, resolved conversations, no bypass');
    console.log('OFFLINE ONLY: fixture validation does not attest or change live GitHub policy');
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}

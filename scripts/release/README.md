# Offline release runner (PM104-K build slice)

Run `node tests/release-runner-check.mjs --sandbox`, then
`node scripts/release/verify-policy.mjs --fixture tests/fixtures/release-policy.json`.
Node and Git are the only dependencies. No packages, GitHub requests or credentials
are needed. The fixture is an offline policy description, not evidence that live
branch protections are enabled.

`runner.mjs --sandbox <temporary-repo> --version <version>` is the local wrapper.
It accepts only remote-free temporary repositories with an explicit sandbox state
file in `.git/release-sandbox.json`. The tests create that file and the commits.
`cut.mjs`, `tag.mjs`, and `back-merge.mjs` export the portable stages used by the
runner. The only implemented adapter is `Sandbox`; hosted execution is unavailable.
State in the sandbox models PRs, reviews, checks and Releases; branch and tag
history uses real local Git objects. This is not a GitHub API integration test.

The sequence ports the local untracked harness's version branch/PR reuse,
seven-day version/SHA-bound owner approval, pinned merge, annotated tag verification,
and resumable back-merge. Strict policy validation replaces the old gate's weak
protection-presence check. Checks bind both head and base; main additionally requires
the latest owner review to approve that version/head/base. Both branch policies must
require strict checks, stale dismissal, resolved conversations and no bypass actors.
Release notes come from the verified tag's CHANGELOG section. Existing tag, PR or
Release conflicts fail closed. Completed duplicate events reuse the saved merge
provenance and require no new review of an already merged PR.

An atomic PR journal records a pending merge before compare-and-swap ref update;
resume completes that operation or refuses a changed base. A directory lock excludes
concurrent runners and is released on handled interruption. After an OS/process kill,
the sandbox lock deliberately fails closed: confirm no runner is active before
removing only `<temporary-repo>/.git/release-runner.lock` and resuming. There is no
automatic stale-lock deletion. Fixtures are trusted sandbox inputs, not authorization
records for production.

No bot identity, secrets, workflows or live protection settings are provisioned by
this slice. Activation and the remaining hosted-policy evidence require separate work.

# Release process

Take each intake row through implementation, integration and owner-approved release.

## Integrate a change

Create `feature/<row>-<slug>` from `develop` for the intake row. Implement its acceptance criteria, update documentation and open a pull request into `develop`. Do not push directly to `main` or `develop`. Require green `No-browser gates` and `Browser gates`, plus a different-model review covering bugs, specification compliance, security and money risks. Resolve findings, merge and verify integration push CI.

## Publish a release

Cut `release/<version>` from accepted `develop`. At an intentional SemVer release boundary, update `package.json`, the mirrors verified by `npm run test:version-authority`, and the changelog. Record the compatibility risks. Run `npm ci`, `npm run test:ci:no-browser` and `npm run test:ci:browser`, then complete the [manual release review](manual-release-review.md). Open a pull request into `main` with the evidence and different-model review. The owner approves after both checks pass. An agent merges the pull request.

Verify push CI for the exact accepted commit, confirm Cloudflare Pages serves that commit, and run deployed evidence. Then create and push the annotated tag for the matching version, publish changelog-based release notes with verification evidence, and back-merge `main` into `develop` through a gated pull request. See [Deployment and release operations](deployment.md) for the commands.

## Verified branch protection

Verified on 2026-11-16 using these commands:

```bash
gh api repos/hiimOmagh/Jarbou3i_Model/branches/main/protection
gh api repos/hiimOmagh/Jarbou3i_Model/branches/develop/protection
```

Both branches require `No-browser gates` and `Browser gates`, enforce rules for administrators, and disable force pushes and deletion. Both require zero approving reviews. Different-model review is project policy, not an enforced GitHub approval. Required checks have `strict: false`.

Sources: [main protection](https://api.github.com/repos/hiimOmagh/Jarbou3i_Model/branches/main/protection) and [develop protection](https://api.github.com/repos/hiimOmagh/Jarbou3i_Model/branches/develop/protection).

## CI coverage

The [workflow](../../.github/workflows/ci.yml) runs on `pull_request` and pushes to `main` and `develop`. No-browser gates generate validators and run the static, schema, contract, security, persistence, language and architecture checks selected by `test:ci:no-browser` in package.json. Fifteen core browser shards cover Chromium, Firefox, WebKit and mobile Chromium after that job succeeds. Browser evidence captures hosted and visual-audit evidence. Browser gates requires the whole core matrix and evidence job to succeed. CI deploys nothing; Cloudflare Pages deploys `main` through its Git integration, and GitHub Pages deployment is retired. See [CI operations](ci.md) for commands and artifacts.

## Hotfix and rollback

Create `hotfix/<slug>` from main. Submit a pull request into main with the same gates and review. After the owner approves, an agent executes the merge, tags the accepted fix and back-merges it into `develop` through a pull request.

For rollback, identify the last accepted release and offending changes. Preserve exported workspace data before testing an older build. Revert the changes on a hotfix branch through a reviewed pull request, run complete gates and ask the owner to approve. After approval, an agent executes the merge and verifies deployment. Back-merge the correction and record affected versions in the changelog. Do not reset or force-push protected branches.

Read the [format-2 rollback warning](../release-notes-draft-format2-rollback.md) before reverting dossier support: format-1-only builds cannot read format-2 cases. Preserve those cases and restore a compatible build if needed. The cap revert in a67f2f8 did not change storage compatibility.

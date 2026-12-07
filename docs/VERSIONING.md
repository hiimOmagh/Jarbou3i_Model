# Versioning Policy

## Product releases

`package.json` is the declared product-version authority during development. The matching annotated Git tag is the immutable identity of an accepted release.

The product epoch resets cleanly to SemVer 2.0.0 starting at `0.1.0` (experimental `2.1.0-alpha.*` prerelease tags are retired historical records). Product versions use Semantic Versioning 2.0.0:

```text
MAJOR.MINOR.PATCH-alpha.N
MAJOR.MINOR.PATCH-beta.N
MAJOR.MINOR.PATCH-rc.N
MAJOR.MINOR.PATCH
```

- `alpha`: incomplete or actively changing product boundary.
- `beta`: feature-complete boundary under broader validation.
- `rc`: intended release contents; only release-blocking corrections are allowed.
- no suffix: accepted stable release.

Commits do not each receive a product version. Changes accumulate under `Unreleased` until a release boundary is intentionally cut. A released tag is immutable: corrections require a new commit and version.

### Epoch reset (`0.1.0`)

Starting at `0.1.0`, the product retires the experimental `2.1.0-alpha.*` prerelease sequence and restarts cleanly on SemVer `0.y.z` (`MAJOR.MINOR.PATCH`, with `-rc.N` preferred for release candidates alongside existing `-alpha.N`/`-beta.N` prerelease grammar, and annotated tags `vX.Y.Z` on `main` only). Analytical lenses use clean human-facing names (**Strategic** and **Biopolitics**) while the compatibility namespaces below remain frozen so all persisted IndexedDB workspaces and canonical bundles remain compatible.

Historical pushed tags (`v2.1.0-alpha.45`, `v2.1.0-alpha.46`, `v2.1.0-alpha.57`, `v2.1.0-alpha.58`) remain immutable historical records in Git and are never deleted or rewritten. Because SemVer `0.1.0` intentionally sorts below `2.1.0-alpha.*` under `git tag --sort=-v:refname`, release tooling must resolve the current release from `package.json` on `main` or `git describe --tags --first-parent --match "v0.*" main` rather than lexicographic version-ref sorting across both epochs.

## Compatibility namespaces

These identities are independent of the product release:

| Namespace | Current identity | Changes when |
|---|---|---|
| Strategic schema | `1.1.0` | The Strategic canonical JSON contract changes |
| Biopolitical schema | `2.1.0` | The Biopolitical canonical JSON contract changes |
| Local workspace format | `3` | Persisted workspace compatibility changes |
| Workspace bundle | `jarbou3i-workspace-bundle@1` | Portable bundle compatibility changes |
| Review ledger | `jarbou3i-operational-review-ledger@1` | Ledger event or integrity semantics change |
| Resolution ledger | Contract-owned version | Resolution transaction compatibility changes |
| Recovery journal | `jarbou3i-editor-recovery@1` | Recovery-record compatibility changes |

A product release may change without changing any compatibility namespace. A compatibility-breaking contract change requires its own namespace change and migration or explicit rejection behavior.

## Release rules

1. Update the declared product version and generated/derived version surfaces together.
2. Run the complete no-browser and browser authorities.
3. Deploy only the exact accepted commit.
4. Run deployed evidence against the canonical production URL.
5. Create and push an annotated tag only after commit parity is confirmed.
6. Publish release notes from the changelog and link verification evidence.
7. Never move or recreate an accepted tag.

Historical version labels without a proven tag remain documentary records, not retroactively verified releases.

## Initiative identities

Initiative IDs name bounded engineering or product work; they are not product
versions and do not imply a release:

```text
REL-AUTH-1
BR-0
GATE-0
UX-0
UIX-1 ... UIX-4
RESEARCH-1
COMPARE-1
CHALLENGE-1
DECIDE-1
CALIBRATE-1
PRODUCT-MODEL-1
```

`GATE-0` is a decision gate and `UX-0` is a design-evidence milestone; neither
claims a runtime capability. `BR-0` is documentation and measurement authority
maintenance. `UIX-*` identifies bounded UI-migration slices.

An initiative or milestone may span several commits or pull requests. A product
version changes only when those changes form a coherent user-facing state.
Tests and runtime code must derive the current product version from
`package.json` or from the validated `app-version` metadata mirror; they must
not create independent hard-coded version authorities.

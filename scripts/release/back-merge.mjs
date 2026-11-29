// Port of release-exec.sh: resume the existing back-merge PR and verify ancestry.
export function backMerge(adapter, version, mergeSha, authorize) {
  const branch = `chore/back-merge-${version}`;
  adapter.ensureRef(branch, mergeSha);
  const pr = adapter.ensurePR(branch, 'develop', mergeSha);
  if (pr.state === 'CLOSED') throw new Error('REFUSED: back-merge PR closed without merging');
  authorize(pr);
  if (pr.state === 'OPEN') adapter.merge(pr);
  if (!adapter.ancestor(mergeSha, adapter.ref('develop'))) throw new Error('REFUSED: back merge has not landed');
}

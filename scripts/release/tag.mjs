// Port of release-exec.sh: an existing tag must resolve to the exact merge SHA.
export function tag(adapter, version, mergeSha) {
  const name = `v${version}`;
  const existing = adapter.ref(`refs/tags/${name}`, true);
  if (existing && existing !== mergeSha) throw new Error('REFUSED: tag points to another commit');
  if (!existing) adapter.createTag(name, mergeSha);
  if (adapter.ref(`refs/tags/${name}`) !== mergeSha) throw new Error('REFUSED: tag SHA verification failed');
  // Read the tagged blob only AFTER verifying provenance, never the working tree.
  const changelog = adapter.blob(mergeSha, 'CHANGELOG.md');
  const lines = changelog.split(/\r?\n/);
  const start = lines.findIndex(line => line === `## ${name}`);
  const end = lines.findIndex((line, index) => index > start && /^## /.test(line));
  const notes = start < 0 ? '' : lines.slice(start + 1, end < 0 ? undefined : end).join('\n').trim();
  if (!notes) throw new Error('REFUSED: tagged CHANGELOG release notes missing');
  adapter.ensureRelease(name, mergeSha, notes);
}

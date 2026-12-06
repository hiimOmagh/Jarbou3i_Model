// Port of release-cut.sh: reuse the version branch/PR, refuse conflicting history.
export function cut(adapter, version) {
  const head = adapter.ref('develop');
  const branch = `release/${version}`;
  const existing = adapter.ref(branch, true);
  if (existing && existing !== head) throw new Error('REFUSED: release branch differs from integration');
  adapter.ensureRef(branch, head);
  return adapter.ensurePR(branch, 'main', head);
}

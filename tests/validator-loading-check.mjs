import assert from "node:assert/strict";
import fs from "node:fs";

// Import the consumer first: no app bootstrap or validator preloading is required.
const integrity = await import("../src/strategic-integrity.js");
const { strategicSchemaValidators } = await import("../src/strategic-schema-validator.js");
assert.ok(strategicSchemaValidators, "generator must expose the eager ESM validator");
assert.equal(strategicSchemaValidators, globalThis.Jarbou3iStrategicSchemaValidators);
assert.ok(Object.isFrozen(strategicSchemaValidators));
await import("../src/contract-repair.js");

const source = fs.readFileSync(new URL("../src/strategic-integrity.js", import.meta.url), "utf8");
const moduleSource = source.replace('"./strategic-schema-validator.js"', JSON.stringify(new URL("../src/strategic-schema-validator.js", import.meta.url).href));
const load = text => import(`data:text/javascript;base64,${Buffer.from(text).toString("base64")}`);
// Reconstruct the previous consumer lookup for differential parity and mutations.
const legacySource = moduleSource.replaceAll("strategicSchemaValidators.canonical", "globalThis.Jarbou3iStrategicSchemaValidators?.canonical");
assert.notEqual(legacySource, moduleSource, "mutation must change a real consumer lookup");
const legacy = await load(legacySource);
const methods = ["validateStrategicAnalysis", "validateStrategicDraft", "salvageStrategicAnalysis"];
const cases = [];
for (const lang of ["ar", "en", "fr"]) {
  const valid = JSON.parse(fs.readFileSync(new URL(`../fixtures/sample-analysis-${lang}.json`, import.meta.url), "utf8"));
  assert.equal(integrity.validateStrategicAnalysis(valid).ok, true, `${lang} first use`);
  const invalid = structuredClone(valid);
  invalid.actors[0].financial = 99;
  const draft = structuredClone(valid);
  delete draft.subject.executive_thesis;
  const broken = structuredClone(valid);
  broken.links[0].to = "missing-record";
  cases.push(valid, invalid, draft, broken, {}, null);
}
const expected = cases.map(value => methods.map(method => legacy[method](value)));
for (const [i, value] of cases.entries()) {
  for (const [j, method] of methods.entries()) assert.deepEqual(integrity[method](value), expected[i][j], `${method} parity case ${i}`);
}
const canonical = strategicSchemaValidators.canonical;
canonical({});
const errors = canonical.errors;
assert.equal(globalThis.Jarbou3iStrategicSchemaValidators.canonical.errors, errors, "legacy and ESM retain AJV error-array identity");

const saved = globalThis.Jarbou3iStrategicSchemaValidators;
try {
  for (const replacement of [undefined, { canonical: () => { throw new Error("poisoned legacy global"); } }]) {
    globalThis.Jarbou3iStrategicSchemaValidators = replacement;
    for (const [i, value] of cases.entries()) {
      for (const [j, method] of methods.entries()) assert.deepEqual(integrity[method](value), expected[i][j], `${method} must ignore legacy global changes`);
    }
  }
  globalThis.Jarbou3iStrategicSchemaValidators = undefined;
  // Mutate each lookup independently; every reverted consumer must be detected.
  let start = 0;
  for (let i = 0; i < 3; i++) {
    const at = moduleSource.indexOf("strategicSchemaValidators.canonical", start);
    assert.ok(at >= 0, `lookup mutation ${i + 1} exists`);
    const mutant = await load(moduleSource.slice(0, at) + "globalThis.Jarbou3iStrategicSchemaValidators?.canonical" + moduleSource.slice(at + "strategicSchemaValidators.canonical".length));
    assert.throws(() => {
      for (const [n, value] of cases.entries()) for (const [j, method] of methods.entries()) assert.deepEqual(mutant[method](value), expected[n][j]);
    }, assert.AssertionError, `mutation ${i + 1} must fail parity`);
    start = at + 1;
  }
} finally {
  globalThis.Jarbou3iStrategicSchemaValidators = saved;
}
console.log("Validator loading: eager first-use/parity AR/EN/FR, shared error identity, deleted/poisoned globals PASS; 3/3 lookup mutations rejected.");

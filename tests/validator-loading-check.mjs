import assert from "node:assert/strict";
import fs from "node:fs";
import { interchangeFrom } from "./helpers/bio-interchange.mjs";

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

// Biopolitical consumers also load eagerly, without an app or window bootstrap.
const { biopoliticsIntegrity } = await import("../src/biopolitics-integrity.js");
assert.ok(biopoliticsIntegrity, "Biopolitical integrity must expose an eager ESM API");
const { biopolitics } = await import("../src/biopolitics.js");
const { biopoliticsSchemaValidators } = await import("../src/biopolitics-schema-validator.js");
const { contractRepair } = await import("../src/contract-repair.js");
await import("../src/biopolitics-sample-i18n.js");
await import("../src/ai-interchange.js");
const interchange = globalThis.Jarbou3iAiInterchange;
const bioGlobals = {
  Jarbou3iBiopolitics: biopolitics,
  Jarbou3iBiopoliticsIntegrity: biopoliticsIntegrity,
  Jarbou3iBiopoliticsSchemaValidators: biopoliticsSchemaValidators,
  Jarbou3iContractRepair: contractRepair,
};
for (const [name, api] of Object.entries(bioGlobals)) {
  assert.equal(globalThis[name], api, `${name}: legacy and ESM share identity`);
  assert.ok(Object.isFrozen(api));
}
const bioCases = [];
for (const lang of ["ar", "en", "fr"]) {
  const valid = JSON.parse(fs.readFileSync(new URL(`../fixtures/sample-analysis-bio-${lang}.json`, import.meta.url), "utf8"));
  assert.equal(biopoliticsIntegrity.validateImport(valid).ok, true, `${lang} Biopolitical first use`);
  const invalid = structuredClone(valid);
  invalid.subject.extra = "Keep this quarantined text";
  const generated = globalThis.Jarbou3iAiInterchange.asReviewableDraft(valid);
  const migrated = structuredClone(generated);
  migrated.analysis_contract = biopolitics.DRAFT_CONTRACT;
  migrated.contract_status = "migrated_draft";
  migrated.migration.adapter = "legacy-six-layer-to-biopolitical-draft-v1";
  assert.equal(biopoliticsIntegrity.validateImport(generated).state, "generated_draft");
  assert.equal(biopoliticsIntegrity.validateImport(migrated).state, "migrated_draft");
  assert.equal(biopoliticsIntegrity.validateImport(generated).ok, true);
  assert.equal(biopoliticsIntegrity.validateImport(migrated).ok, true);
  bioCases.push(valid, invalid, generated, migrated, {}, null);
}
const inspect = value => ({
  validation: biopoliticsIntegrity.validateImport(value),
  repair: contractRepair.repairBiopolitical(value),
});
const bioExpected = bioCases.map(inspect);
const salvageInputs = [structuredClone(bioCases[1]), structuredClone(bioCases[0])];
salvageInputs[1].subject = {};
const salvageExpected = salvageInputs.map(value => contractRepair.salvageBiopolitical(value));
assert.equal(salvageExpected[1].validation.state, "generated_draft");
const lensCalls = () => ["ar", "en", "fr"].map((lang, i) => ({
  template: interchange.buildTemplate(lang, "research", "none"),
  compiled: interchange.compile(interchangeFrom(bioCases[i * 6]), { generatedAt: bioCases[i * 6].generated_at }),
}));
const lensExpected = lensCalls();
biopoliticsSchemaValidators.canonical({});
assert.equal(globalThis.Jarbou3iBiopoliticsSchemaValidators.canonical.errors, biopoliticsSchemaValidators.canonical.errors);
try {
  for (const replacement of [undefined, new Proxy({}, { get() { throw new Error("poisoned legacy Biopolitical global"); } })]) {
    for (const name of Object.keys(bioGlobals)) globalThis[name] = replacement;
    for (const [i, value] of bioCases.entries()) assert.deepEqual(inspect(value), bioExpected[i], `Biopolitical parity case ${i} ignores legacy globals`);
    for (const [i, value] of salvageInputs.entries()) assert.deepEqual(contractRepair.salvageBiopolitical(value), salvageExpected[i], "canonical and draft salvage ignore legacy globals");
    assert.deepEqual(lensCalls(), lensExpected, "interchange lens services ignore legacy globals");
  }
} finally {
  Object.assign(globalThis, bioGlobals);
}
console.log("Biopolitical loading: eager ESM APIs, AR/EN/FR canonical/draft validation and repair, shared identity, deleted/poisoned globals PASS.");

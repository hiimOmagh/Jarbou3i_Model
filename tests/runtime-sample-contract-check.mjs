import assert from "node:assert/strict";
import fs from "node:fs";

await import("../src/strategic-schema-validator.js");
const { validateStrategicAnalysis } = await import("../src/strategic-integrity.js");
const { cloneSample } = await import("../src/features/topic-starters.js");
const { LAYER_META } = await import("../src/core/mvp-parser.js");

for (const language of ["ar", "en", "fr"]) {
  const fixture = JSON.parse(fs.readFileSync(new URL(`../fixtures/sample-analysis-${language}.json`, import.meta.url), "utf8"));
  const result = validateStrategicAnalysis(fixture);
  assert.equal(result.ok, true, `${language} canonical fixture failed: ${JSON.stringify(result.errors)}`);
  assert.equal(result.analysis.language, language, `${language} canonical fixture changed language`);
  assert.equal(result.analysis.analysis_lens, "strategic", `${language} canonical fixture changed lens`);

  const strategicSample = cloneSample("strategic", language);
  assert.equal(strategicSample.analysis_lens, "strategic", `${language} Strategic starter changed lens`);
  assert.equal(strategicSample.language, language, `${language} Strategic starter changed language`);
  assert.equal(strategicSample.layers.length, LAYER_META.strategic.length, `${language} Strategic starter lost 6-station identity`);

  const bioSample = cloneSample("biopolitical", language);
  assert.equal(bioSample.analysis_lens, "biopolitical", `${language} Biopolitics starter changed lens`);
  assert.equal(bioSample.language, language, `${language} Biopolitics starter changed language`);
  assert.equal(bioSample.layers.length, LAYER_META.biopolitical.length, `${language} Biopolitics starter lost 9-station identity`);
}

console.log("Runtime Strategic and Biopolitics samples validate in AR/EN/FR.");

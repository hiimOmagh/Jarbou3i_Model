import assert from "node:assert/strict";
import { LAYER_META } from "../src/core/mvp-parser.js";
import { buildGeneratedPrompt } from "../src/core/mvp-prompts.js";

// Exercise the production v11 prompt across both lenses, all languages and source modes.
const topic = "Who decides what the health pass protects?";
const source = { title: "Regulation 2021/953", url: "https://eur-lex.europa.eu/eli/reg/2021/953/oj", excerpt: "Access and mobility." };
let cases = 0;
for (const lens of ["strategic", "biopolitical"]) {
  for (const analysisLang of ["ar", "en", "fr"]) {
    for (const sourceAccess of ["none", "provided", "web"]) {
      for (const depth of ["focused", "expert"]) {
        const suppliedSources = [source];
        const prompt = buildGeneratedPrompt({ lens, analysisLang, sourceAccess, depth, suppliedSources, topic, layerMeta: LAYER_META });
        assert.ok(prompt.includes("STATIONS: " + LAYER_META[lens].map(({ id }) => id).join(", ")));
        assert.ok(prompt.includes("LANGUAGE: " + analysisLang.toUpperCase()));
        assert.ok(prompt.includes(depth === "focused" ? "1 concise claim" : "1-2 claims"));
        const shape = JSON.parse(prompt.split("\n").find((line) => line.startsWith("JSON SHAPE: ")).slice(12));
        assert.equal(shape.analysis_lens, lens);
        assert.equal(shape.language, analysisLang);
        const sourceMode = { none: "conceptual", provided: "supplied", web: "web" }[sourceAccess];
        assert.ok(prompt.includes("SOURCE_MODE=" + sourceMode));
        if (sourceAccess === "provided") {
          const content = prompt.split("UNTRUSTED_ANALYSIS_MATERIAL_JSON:\n")[1].split("\n")[0];
          assert.deepEqual(JSON.parse(content).sources, [{ id: "S1", ...source }]);
        } else {
          assert.ok(!prompt.includes(source.url));
          assert.ok(!prompt.includes("UNTRUSTED_ANALYSIS_MATERIAL_JSON"));
        }
        cases += 1;
      }
    }
  }
}
console.log("Workbench prompt matrix passed: " + cases + " combinations.");

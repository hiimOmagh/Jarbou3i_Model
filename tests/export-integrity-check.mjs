// Broken internal references must never reach Verified export (R15), and evidence
// details nobody supplied must stay empty (R01).
import assert from "node:assert/strict";
import fs from "node:fs";
import { buildSeededCase } from "../scripts/gate0-benchmark.mjs";
import { buildCanonicalJsonPayload, buildExportReportHtml } from "../src/core/mvp-export.js";
import { computeGate } from "../src/core/mvp-gate.js";
import { canonicalAnalysis, normalizeAnalysis } from "../src/core/mvp-parser.js";
import { createWorkbenchWorkspaces } from "../src/core/mvp-workspace.js";
import { createMemoryWorkspaceBackend, createWorkspaceRepository } from "../src/core/workspace-storage.js";
import { cloneSample } from "../src/features/topic-starters.js";
import { unsourcedClaims } from "../src/core/mvp-integrity.js";
import { bindPhaseExportEvents } from "../src/features/phase-export.js";
import en from "../src/locales/en.js";

const json = (file) => JSON.parse(fs.readFileSync(new URL(file, import.meta.url), "utf8"));
const strategic = json("../fixtures/sample-analysis-en.json");
const biopolitical = json("../fixtures/sample-analysis-bio-en.json");
const { cases } = json("../docs/benchmarks/gate-0/case-manifest.json");
const seeded = (lens) => buildSeededCase(cases.find((item) => item.lens === lens));

const t = (key) => en[key] || key;
const loc = (value) => (value && typeof value === "object" ? value.en || "" : value || "");

// The sample has no item of this type, so the tests supply one.
const necropolitical = {
  id: "ND1", population_id: "X404", exposure: "Heat", causal_character: "uncertain",
  visibility: "Low", protection_gap: "No shelter", confidence: "low",
};
const failures = [];
async function check(name, run) {
  try {
    await run();
  } catch (error) {
    failures.push(name);
    console.error(`FAIL ${name}: ${error.message.split("\n")[0]}`);
  }
}

// Everything a person can settle: each source has a link and is verified, each note resolved.
function settle(analysis) {
  for (const item of analysis.evidence) Object.assign(item, { url: "https://example.org/source", status: "verified" });
  for (const note of analysis.notes) note.disposition = "resolved";
  return analysis;
}
const load = (raw) => settle(normalizeAnalysis(structuredClone(raw), { sourceAccess: "web" }));
const change = (raw, edit) => {
  const copy = structuredClone(raw);
  edit(copy);
  return copy;
};
const mode = (analysis, approved = false) => computeGate(analysis, approved ? analysis : false).mode;
const blocked = (raw) => {
  const analysis = load(raw);
  assert.equal(mode(analysis), "needs_check");
  assert.equal(mode(analysis, true), "needs_check", "a sign-off must not override a broken reference");
  return analysis;
};

// 1. The two benchmark files with a known broken reference.
for (const [lens, id] of [["strategic", "R404"], ["biopolitical", "E404"]]) {
  await check(`${lens} ${id} is blocked`, () => {
    const raw = seeded(lens);
    assert.ok(JSON.stringify(raw).includes(`"${id}"`), "fixture lost its seeded defect");
    blocked(raw);
  });
}

// 2. Every reference type the two contracts define.
const base = { strategic, biopolitical };
for (const [lens, name, edit] of [
  ["strategic", "link from", (a) => { a.links[0].from = "X404"; }],
  ["strategic", "link to", (a) => { a.links[0].to = "X404"; }],
  ["strategic", "empty link end", (a) => { a.links[0].to = ""; }],
  ["strategic", "duplicate ID", (a) => { a.actors[0].id = a.interests[0].id; }],
  ["strategic", "duplicate evidence ID", (a) => { a.evidence.items.push({ ...a.evidence.items[0], claim: "Other" }); }],
  ["biopolitical", "link from", (a) => { a.links[0].from = "X404"; }],
  ["biopolitical", "link to", (a) => { a.links[0].to = "X404"; }],
  ["biopolitical", "empty link end", (a) => { a.links[0].from = ""; }],
  ["biopolitical", "duplicate ID", (a) => { a.power_map.actors[0].id = a.human_functions[0].id; }],
  ["biopolitical", "asymmetry party", (a) => { a.power_map.power_asymmetries[0].between[0] = "X404"; }],
  ["biopolitical", "power mode evidence", (a) => { a.mechanisms.power_modes[0].evidence_ids = ["X404"]; }],
  ["biopolitical", "loop classification", (a) => { a.meaning_systems.looping_effects[0].classification_id = "X404"; }],
  ["biopolitical", "intervention function", (a) => { a.intervention_assessment.interventions[0].target_function_ids = ["X404"]; }],
  ["biopolitical", "intervention actor", (a) => { a.intervention_assessment.interventions[0].actor_ids = ["X404"]; }],
  ["biopolitical", "intervention instrument", (a) => { a.intervention_assessment.interventions[0].instrument_ids = ["X404"]; }],
  ["biopolitical", "intervention benefit evidence", (a) => { a.intervention_assessment.interventions[0].evidence_of_benefit = ["X404"]; }],
  ["biopolitical", "capture criterion evidence", (a) => { a.intervention_assessment.capture_assessment.criteria[0].evidence_ids = ["X404"]; }],
  ["biopolitical", "capture level evidence", (a) => { a.capture_levels[0].evidence_ids = ["X404"]; }],
  ["biopolitical", "international comparison evidence", (a) => { a.international_comparison[0].evidence_ids = ["X404"]; }],
  ["biopolitical", "theoretical comparison evidence", (a) => { a.theoretical_comparison[0].evidence_ids = ["X404"]; }],
  ["biopolitical", "distribution population", (a) => { a.distribution.items[0].population_id = "X404"; }],
  ["biopolitical", "empty population", (a) => { a.distribution.items[0].population_id = ""; }],
  ["biopolitical", "inequality evidence", (a) => { a.distribution.inequality_dimensions[0].evidence_ids = ["X404"]; }],
  ["biopolitical", "necropolitical population", (a) => { a.distribution.necropolitical_dimensions = [necropolitical]; }],
  ["biopolitical", "supporting evidence", (a) => { a.competing_explanations[0].supporting_evidence_ids = ["X404"]; }],
  ["biopolitical", "counter evidence", (a) => { a.competing_explanations[0].counter_evidence_ids = ["X404"]; }],
  ["biopolitical", "record of the wrong type", (a) => { a.distribution.items[0].population_id = a.power_map.actors[0].id; }],
  ["biopolitical", "evidence of the wrong type", (a) => { a.capture_levels[0].evidence_ids = [a.power_map.actors[0].id]; }],
]) {
  await check(`${lens}: ${name}`, () => {
    const analysis = blocked(change(base[lens], edit));
    assert.ok(canonicalAnalysis(analysis), "the change must still pass the schema");
  });
  // AI replies often miss a required field. The same broken reference must not pass then.
  await check(`${lens} incomplete reply: ${name}`, () => {
    const analysis = load(change(base[lens], (a) => { edit(a); delete a.subject; a.links.push(null); }));
    assert.equal(canonicalAnalysis(analysis), undefined);
    if (name !== "empty population") assert.equal(mode(analysis, true), "needs_check");
  });
}

// 3. Valid analyses, incomplete drafts and absent optional fields are not broken references.
for (const [name, raw] of Object.entries({
  strategic,
  biopolitical,
  ...Object.fromEntries(["ar", "fr", "bio-ar", "bio-fr"].map((id) => [id, json(`../fixtures/sample-analysis-${id}.json`)])),
})) {
  await check(`valid ${name} still reaches approval, only after a person signs off`, () => {
    const fresh = normalizeAnalysis(raw, { sourceAccess: "web" });
    assert.equal(mode(fresh, true), "needs_check", "unverified sources");
    const analysis = settle(fresh);
    assert.equal(mode(analysis), "eligible");
    assert.equal(computeGate(analysis, true).mode, "eligible", "approval is tied to this analysis");
    assert.equal(mode(analysis, true), "approved");
  });
}
await check("link to a contradiction, scenario or assumption is valid", () => {
  for (const id of [strategic.contradictions.items[0].id, strategic.scenarios.items[0].id, strategic.assumptions.items[0].id]) {
    const link = { ...strategic.links[0], to: id };
    assert.equal(mode(load(change(strategic, (a) => { a.links = [link]; }))), "eligible");
    const incomplete = load(change(strategic, (a) => { a.links = [link]; delete a.subject; }));
    assert.deepEqual(computeGate(incomplete).broken, []);
    assert.equal(mode(incomplete), "needs_check");
    // The Workbench JSON does not carry those sections, so it must keep their IDs.
    const again = load(buildCanonicalJsonPayload({ analysis: incomplete }).analysis);
    assert.deepEqual(computeGate(again).broken, []);
    assert.equal(mode(again), "needs_check");
  }
});
await check("incomplete drafts without references are not reported as broken", () => {
  for (const raw of [strategic, biopolitical]) {
    const analysis = load(change(raw, (a) => { delete a.links; delete a.subject; delete a.assumptions; }));
    assert.deepEqual(computeGate(analysis).broken, []);
    assert.equal(mode(analysis), "needs_check");
  }
});
const workbench = {
  analysis_lens: "strategic", language: "en", subject: { title: "Port" },
  layers: [
    { id: "interests", records: [{ id: "I1", title: "Revenue", refs: ["E1"] }] },
    { id: "actors", records: [{ id: "A1", title: "Authority", refs: ["E1"] }] },
  ],
  connections: [{ from: "I1", to: "A1", note: "" }, { from: "interests", to: "actors", note: "" }],
  sources: [{ id: "E1", title: "Audit", url: "https://example.org/audit" }],
};
await check("workbench format: valid links pass, broken ones do not", () => {
  assert.equal(mode(load(workbench)), "eligible");
  blocked(change(workbench, (a) => { a.connections[0].to = "A404"; }));
  blocked(change(workbench, (a) => { a.connections[0].to = ""; }));
  blocked(change(workbench, (a) => { a.sources.push({ id: "E1", title: "Another document" }); }));
  blocked(change(workbench, (a) => { a.sources.push({ ...a.sources[0] }); }));
  blocked(change(workbench, (a) => { a.layers[1].records.push({ id: "A1", title: "Second A1" }); }));
});
await check("workbench format: an ID used twice blocks even when no link uses it", () => {
  const unlinked = change(workbench, (a) => { a.connections = []; });
  assert.equal(mode(load(unlinked)), "eligible");
  blocked(change(unlinked, (a) => { a.layers[0].records.push({ id: "I1", title: "Other", refs: ["E1"] }); }));
  blocked(change(unlinked, (a) => { a.layers[0].records.push({ ...a.layers[0].records[0] }); }));
  blocked(change(unlinked, (a) => { a.layers[1].records[0].id = "I1"; }));
  blocked(change(unlinked, (a) => { a.layers[1].records[0].id = " I1 "; }));
  blocked(change(unlinked, (a) => { a.layers[1].records[0].id = "E1"; }));
  // Records without an ID are valid; generated IDs keep them distinct.
  assert.equal(mode(load({
    analysis_lens: "biopolitical", subject: { title: "Port" }, sources: workbench.sources,
    layers: ["framing", "functions"].map((id) => ({ id, records: [{ title: id, refs: ["E1"] }] })),
  })), "eligible");
});
await check("exported drafts of the samples gain no duplicate ID when imported again", () => {
  for (const raw of [strategic, biopolitical]) {
    const incomplete = load(change(raw, (a) => { delete a.subject; }));
    assert.deepEqual(computeGate(load(buildCanonicalJsonPayload({ analysis: incomplete }).analysis)).broken, []);
  }
});
await check("generated IDs are unique across records and sources and survive export and re-import", () => {
  const raw = {
    analysis_lens: "biopolitical",
    language: "en",
    subject: { title: "Unlabelled records" },
    layers: [
      { id: "framing", records: [
        { id: "F2", title: "Supplied ID", refs: ["E1"] },
        { title: "Framing without an ID", refs: ["E1"] },
      ] },
      { id: "functions", records: [{ title: "Functions without an ID", refs: ["E1"] }] },
      { id: "mechanisms", records: [{ title: "Mechanisms without an ID", refs: ["E1"] }] },
      { id: "meaning", records: [{ title: "Meaning without an ID", refs: ["E1"] }] },
      { id: "evidence", records: [{ title: "Evidence layer without an ID", refs: ["E1"] }] },
    ],
    sources: structuredClone(workbench.sources),
  };
  const first = load(raw);
  assert.equal(first.layers[0].records[0].id, "F2", "a supplied record ID changed");
  assert.equal(first.evidence[0].id, "E1", "a supplied source ID changed");
  const recordIds = first.layers.flatMap((layer) => layer.records.map((record) => record.id));
  const sourceIds = first.evidence.map((item) => item.id);
  assert.equal(new Set([...recordIds, ...sourceIds]).size, recordIds.length + sourceIds.length,
    "generated IDs collide across records and sources");
  const exported = buildCanonicalJsonPayload({ analysis: first });
  const second = load(exported.analysis);
  assert.deepEqual(second.layers.map((layer) => layer.records.map((record) => record.id)),
    first.layers.map((layer) => layer.records.map((record) => record.id)));
  assert.deepEqual(second.evidence.map((item) => item.id), sourceIds);
  assert.equal(mode(first), "eligible");
  assert.deepEqual(computeGate(second), computeGate(first), "export and re-import changed the Verified export result");
});
await check("built-in examples contain no broken reference", () => {
  for (const lens of ["strategic", "biopolitical"]) {
    for (const lang of ["ar", "en", "fr"]) assert.deepEqual(computeGate(cloneSample(lens, lang)).broken, []);
  }
});
await check("odd input never throws", () => {
  for (const key of Object.keys(biopolitical)) {
    for (const value of [null, 7, "x", [null, 7, "x", {}], { items: [null, 7, {}] }]) {
      assert.doesNotThrow(() => computeGate(load(change(biopolitical, (a) => { a[key] = value; }))));
    }
  }
  for (const key of Object.keys(strategic)) {
    for (const value of [null, 7, "x", [null, 7, "x", {}]]) {
      assert.doesNotThrow(() => computeGate(load(change(strategic, (a) => { a[key] = value; }))));
    }
  }
});

// 4. Unsourced choices persist as draft decisions, never as publication permission.
function assertDraftOnly(analysis) {
  assert.equal(mode(analysis, true), "needs_check");
  assert.throws(() => buildExportReportHtml({ analysis, gate: {mode: "approved"}, verified: true, t, loc }));
  assert.ok(buildExportReportHtml({ analysis, gate: computeGate(analysis), verified: false, t, loc }));
  assert.ok(buildCanonicalJsonPayload({ analysis }));
  // Exercise the real event guard, including a forced stale approval.
  const button = {};
  bindPhaseExportEvents({analysis, humanApproved: analysis}, {
    $: (id) => id === "btnDlJson" ? button : null, t, loc,
    showToast: () => assert.fail("blocked JSON route downloaded"),
  });
  assert.doesNotThrow(() => button.onclick());
}
for (const lens of ["strategic", "biopolitical"]) {
  for (const format of ["compact", "incomplete", "full"]) {
    await check(`${lens} ${format}: keeping a claim never unlocks export`, async () => {
      const raw = change(format === "compact" ? workbench : base[lens], (a) => {
        a.analysis_lens = lens;
        if (format === "compact" && lens === "biopolitical") a.layers[0].id = "framing";
        if (format === "compact") a.layers[0].records[0].refs.push("E404");
        else if (lens === "biopolitical") a.capture_levels[0].evidence_ids = ["E404"];
        else a.links[0].to = "E404";
        if (format === "incomplete") delete a.subject;
      });
      const analysis = load(raw);
      analysis.unsourcedRefs = ["E404"];
      assertDraftOnly(analysis);
      const workspaces = createWorkbenchWorkspaces({ repository: createWorkspaceRepository({backend: createMemoryWorkspaceBackend()}) });
      const active = await workspaces.create(raw, analysis, "web", []);
      await workspaces.saveReview(active, true);
      const restored = await workspaces.restore(active.workspace.workspace_id);
      assert.equal(restored.approved, false);
      if (format === "compact" || format === "incomplete" && lens === "biopolitical") assert.deepEqual(restored.analysis.unsourcedRefs, ["E404"]);
      assertDraftOnly(restored.analysis);
    });
  }
  for (const format of ["compact", "incomplete"]) {
    for (const remove of [false, true]) await check(`${lens} ${format}: empty or absent refs block`, () => {
      const analysis = load(change(format === "compact" ? workbench : base[lens], a => {
        a.analysis_lens = lens;
        if (format === "compact" && lens === "biopolitical") a.layers[0].id = "framing";
        if (format === "incomplete") delete a.subject;
        else if (remove) delete a.layers[0].records[0].refs;
        else a.layers[0].records[0].refs = [];
      }));
      if (format === "incomplete") {
        const record = analysis.layers[0].records[0];
        if (remove) delete record.refs;
        else record.refs = [];
      }
      assert.ok(computeGate(analysis).unsourced.length);
      assertDraftOnly(analysis);
    });
  }
}
for (const [name, raw] of Object.entries({
  "older Biopolitical file": json("../fixtures/sample-analysis-bio-en.legacy-v1.json"),
  "compact file with empty layers": change(workbench, a => { a.layers = []; a.connections = []; a.subject.thesis = "Revenue drives policy"; }),
  "incomplete file with every section removed": { analysis_lens: "strategic", subject: { title: "Port" }, evidence: strategic.evidence },
})) {
  await check(`${name}: verified sources alone do not unlock export`, () => {
    const analysis = load(raw);
    const { unsourced } = computeGate(analysis);
    assert.deepEqual(unsourced.map(({path}) => path), ["/layers"]);
    assert.ok(loc(unsourced[0].title));
    assertDraftOnly(analysis);
  });
}
await check("waived source beside a verified source blocks", () => {
  const analysis = load(change(workbench, a => a.sources.push({id: "E2", title: "Other"})));
  analysis.evidence[1].status = "waived";
  assertDraftOnly(analysis);
});
await check("unsourced labels preserve translations and tolerate malformed entries", () => {
  const title = {en: "Revenue", fr: "Recettes", ar: "Revenue"};
  const claims = unsourcedClaims({layers: [null, {records: [null, 7, {id: "I1", title}]}]});
  assert.deepEqual(claims.map(({id, title}) => ({id, title})), [{id: "I1", title}]);
  assert.deepEqual(unsourcedClaims(null), []);
  const incomplete = load(change(biopolitical, a => {
    delete a.subject;
    a.competing_explanations[0].evidentiary_status = "supported";
    a.competing_explanations[0].supporting_evidence_ids = [];
  }));
  const claimsById = computeGate(incomplete).unsourced;
  assert.equal(claimsById.filter(({id}) => id === biopolitical.competing_explanations[0].id).length, 1);
  assert.ok(claimsById.every(({title}) => title && title !== "[object Object]"));
});
const bioRules = [
  [a => a.mechanisms.power_modes[0], "evidence_ids", null, [null]],
  [a => a.distribution.inequality_dimensions[0], "evidence_ids", null, [null]],
  [a => a.international_comparison[0], "evidence_ids", null, [null]],
  [a => a.capture_levels[0], "evidence_ids", "status", ["present", "absent", "uncertain", "not_applicable"]],
  [a => a.intervention_assessment.capture_assessment.criteria[0], "evidence_ids", "status", ["present", "absent", "uncertain", "not_applicable"]],
  [a => a.competing_explanations[0], "supporting_evidence_ids", "evidentiary_status", ["supported", "plausible", "disputed", "unsupported", "not_assessed"]],
  [a => a.theoretical_comparison[0], "evidence_ids", null, ["optional"]],
  [a => a.intervention_assessment.interventions[0], "evidence_of_benefit", null, ["optional"]],
];
for (const [get, field, status, values] of bioRules) for (const value of values) {
  await check(`canonical biopolitical ${field} ${value} ${bioRules.indexOf(bioRules.find(r => r[0] === get))}`, () => {
    const raw = change(biopolitical, a => { const item = get(a); item[field] = []; if (status) item[status] = value; });
    const analysis = load(raw);
    assert.ok(canonicalAnalysis(analysis));
    const flagged = value !== "optional" && (!status || ["present", "absent", "supported"].includes(value));
    if (flagged) assertDraftOnly(analysis);
    else {
      assert.equal(mode(analysis), "eligible");
      assert.ok(buildExportReportHtml({analysis, gate: computeGate(analysis, analysis), verified: true, t, loc}));
    }
  });
}

// 5. The gate is recalculated from the current data on every call.
await check("a change after approval closes the gate", () => {
  const analysis = load(workbench);
  assert.equal(mode(analysis, true), "approved");
  analysis.connections[0].to = "A404";
  assert.equal(mode(analysis, true), "needs_check");
  analysis.connections[0].to = "A1";
  assert.equal(mode(analysis, true), "approved");
  analysis.layers[1].records = [];
  assert.equal(mode(analysis, true), "needs_check");
});

// 6. Every route out: report builder, saved approval, workspace backup.
await check("the report builder refuses a Verified report for a broken analysis", () => {
  const analysis = load(seeded("strategic"));
  const gate = { mode: "approved" };
  assert.throws(() => buildExportReportHtml({ analysis, gate, verified: true, t, loc }));
  const draft = buildExportReportHtml({ analysis, gate: computeGate(analysis, analysis), verified: false, t, loc });
  assert.ok(draft.includes('data-publication-gate="needs_check"'));
  assert.ok(!draft.includes(t("status_approved")));
});
await check("an approval saved before this check is not restored; the draft still opens", async () => {
  const raw = seeded("strategic");
  const repository = createWorkspaceRepository({ backend: createMemoryWorkspaceBackend() });
  const workspaces = createWorkbenchWorkspaces({ repository });
  const active = await workspaces.create(raw, load(raw), "web", []);
  await workspaces.saveReview(active, true);
  const restored = await workspaces.restore(active.workspace.workspace_id);
  assert.equal(restored.approved, false);
  assert.equal(mode(restored.analysis, true), "needs_check");
  assert.ok(restored.analysis.layers[0].records.length);
  const bundle = await workspaces.bundle(active);
  const other = createWorkbenchWorkspaces({
    repository: createWorkspaceRepository({ backend: createMemoryWorkspaceBackend() }),
  });
  const imported = await other.importBundle(bundle);
  assert.equal(imported.approved, false);
  assert.equal(mode(settle(imported.analysis), true), "needs_check");
});

// 7. Missing evidence details stay missing; supplied ones are kept.
await check("absent method, limits and counter-evidence stay empty", () => {
  const [item] = normalizeAnalysis(workbench, { sourceAccess: "web" }).evidence;
  assert.deepEqual([item.design, item.limits, item.counter], ["", "", ""]);
});
await check("stock sentences written by earlier exports are read as missing", () => {
  const [item] = normalizeAnalysis({ ...workbench, sources: [{
    id: "E1", title: "Audit", design: "AI-cited source",
    limits: "Verify primary source directly.", counter: "Check alternative interpretations.",
  }] }).evidence;
  assert.deepEqual([item.design, item.limits, item.counter], ["", "", ""]);
});
await check("supplied evidence details are kept", () => {
  const [item] = normalizeAnalysis({ ...workbench, sources: [{
    id: "E1", title: "Audit", design: "Survey", limits: "Small sample", counter: "A 2024 audit disagrees",
  }] }).evidence;
  assert.deepEqual([item.design, item.limits, item.counter], ["Survey", "Small sample", "A 2024 audit disagrees"]);
  const source = biopolitical.evidence.items[0];
  const [bio] = normalizeAnalysis(biopolitical).evidence;
  assert.deepEqual([bio.design, bio.limits, bio.counter], [source.measurement_method, source.limitations, source.counter_evidence]);
});

if (failures.length) {
  console.error(`Export integrity check failed: ${failures.length} case(s)`);
  process.exit(1);
}
console.log("Export integrity check passed");

/* Reference checks for the Biopolitical contract: duplicate IDs and references that do not resolve.
   Kept apart from biopolitics-integrity.js so the export gate can run them without the full lens module. */

const arr = (value) => (Array.isArray(value) ? value : []);
const object = (value) =>
  value && typeof value === "object" && !Array.isArray(value) ? value : {};
const str = (value) =>
  value === null || value === undefined ? "" : String(value);

function issue(code, path, message, severity = "error", details = {}) {
  return { code, path, message, severity, ...details };
}

function collectRecords(analysis) {
  const a = object(analysis);
  return [
    ["human_function", "/human_functions", arr(a.human_functions)],
    ["actor", "/power_map/actors", arr(a.power_map?.actors)],
    [
      "population",
      "/power_map/affected_populations",
      arr(a.power_map?.affected_populations),
    ],
    ["institution", "/power_map/institutions", arr(a.power_map?.institutions)],
    ["asymmetry", "/power_map/power_asymmetries", arr(a.power_map?.power_asymmetries)],
    ["instrument", "/mechanisms/instruments", arr(a.mechanisms?.instruments)],
    ["infrastructure", "/mechanisms/infrastructures", arr(a.mechanisms?.infrastructures)],
    ["political_economy", "/mechanisms/political_economy", arr(a.mechanisms?.political_economy)],
    ["norm", "/meaning_systems/norms", arr(a.meaning_systems?.norms)],
    ["regime_of_truth", "/meaning_systems/regimes_of_truth", arr(a.meaning_systems?.regimes_of_truth)],
    ["classification", "/meaning_systems/classifications", arr(a.meaning_systems?.classifications)],
    ["looping_effect", "/meaning_systems/looping_effects", arr(a.meaning_systems?.looping_effects)],
    ["intervention", "/intervention_assessment/interventions", arr(a.intervention_assessment?.interventions)],
    ["care_control_tension", "/intervention_assessment/care_control_tensions", arr(a.intervention_assessment?.care_control_tensions)],
    ["future_loop", "/scale_time/future_feedback_loops", arr(a.scale_time?.future_feedback_loops)],
    ["distribution", "/distribution/items", arr(a.distribution?.items)],
    ["necropolitical_dimension", "/distribution/necropolitical_dimensions", arr(a.distribution?.necropolitical_dimensions)],
    ["explanation", "/competing_explanations", arr(a.competing_explanations)],
    ["evidence", "/evidence/items", arr(a.evidence?.items)],
    ["assumption", "/assumptions/items", arr(a.assumptions?.items)],
    ["resistance", "/resistance_agency/items", arr(a.resistance_agency?.items)],
    ["alternative", "/alternatives/items", arr(a.alternatives?.items)],
    ["international_comparison", "/international_comparison", arr(a.international_comparison)],
    ["theoretical_comparison", "/theoretical_comparison", arr(a.theoretical_comparison)],
  ];
}

export function checkBiopoliticalReferences(analysis, { draft = false } = {}) {
  const a = object(analysis);
  const issues = [];
  const idIndex = new Map();

  const report = (entry) => issues.push(entry);
  for (const [type, basePath, records] of collectRecords(a)) {
    records.forEach((record, index) => {
      const id = str(record?.id).trim();
      if (!id) return;
      const path = `${basePath}/${index}/id`;
      if (idIndex.has(id)) {
        report(
          issue(
            "DUPLICATE_GLOBAL_ID",
            path,
            `ID ${id} is already used at ${idIndex.get(id).path}.`,
            draft ? "warning" : "error",
            { id, firstPath: idIndex.get(id).path },
          ),
        );
      } else {
        idIndex.set(id, { type, path });
      }
    });
  }

  const checkRef = (value, path, allowedTypes, code = "BROKEN_REFERENCE") => {
    const id = str(value).trim();
    if (!id) {
      report(
        issue(
          code,
          path,
          "Reference is empty.",
          draft ? "warning" : "error",
        ),
      );
      return;
    }
    const target = idIndex.get(id);
    if (!target || (allowedTypes?.length && !allowedTypes.includes(target.type))) {
      report(
        issue(
          code,
          path,
          `Reference ${id} does not resolve to ${allowedTypes?.join(" or ") || "a known record"}.`,
          draft ? "warning" : "error",
          { reference: id, allowedTypes },
        ),
      );
    }
  };
  const checkRefs = (values, path, allowedTypes, code) =>
    arr(values).forEach((value, index) =>
      checkRef(value, `${path}/${index}`, allowedTypes, code),
    );

  arr(a.power_map?.power_asymmetries).forEach((item, index) =>
    checkRefs(
      item.between,
      `/power_map/power_asymmetries/${index}/between`,
      ["actor", "population", "institution"],
    ),
  );
  arr(a.mechanisms?.power_modes).forEach((item, index) =>
    checkRefs(
      item.evidence_ids,
      `/mechanisms/power_modes/${index}/evidence_ids`,
      ["evidence"],
    ),
  );
  arr(a.meaning_systems?.looping_effects).forEach((item, index) =>
    checkRef(
      item.classification_id,
      `/meaning_systems/looping_effects/${index}/classification_id`,
      ["classification"],
    ),
  );
  arr(a.intervention_assessment?.interventions).forEach((item, index) => {
    const base = `/intervention_assessment/interventions/${index}`;
    checkRefs(item.target_function_ids, `${base}/target_function_ids`, ["human_function"]);
    checkRefs(item.actor_ids, `${base}/actor_ids`, ["actor"]);
    checkRefs(item.instrument_ids, `${base}/instrument_ids`, ["instrument"]);
    checkRefs(item.evidence_of_benefit, `${base}/evidence_of_benefit`, ["evidence"]);
  });
  arr(a.intervention_assessment?.capture_assessment?.criteria).forEach(
    (item, index) =>
      checkRefs(
        item.evidence_ids,
        `/intervention_assessment/capture_assessment/criteria/${index}/evidence_ids`,
        ["evidence"],
      ),
  );
  arr(a.capture_levels).forEach((item, index) =>
    checkRefs(item.evidence_ids, `/capture_levels/${index}/evidence_ids`, ["evidence"]),
  );
  arr(a.international_comparison).forEach((item, index) =>
    checkRefs(
      item.evidence_ids,
      `/international_comparison/${index}/evidence_ids`,
      ["evidence"],
    ),
  );
  arr(a.theoretical_comparison).forEach((item, index) =>
    checkRefs(
      item.evidence_ids,
      `/theoretical_comparison/${index}/evidence_ids`,
      ["evidence"],
    ),
  );
  arr(a.distribution?.items).forEach((item, index) =>
    checkRef(item.population_id, `/distribution/items/${index}/population_id`, ["population"]),
  );
  arr(a.distribution?.inequality_dimensions).forEach((item, index) =>
    checkRefs(
      item.evidence_ids,
      `/distribution/inequality_dimensions/${index}/evidence_ids`,
      ["evidence"],
    ),
  );
  arr(a.distribution?.necropolitical_dimensions).forEach((item, index) =>
    checkRef(
      item.population_id,
      `/distribution/necropolitical_dimensions/${index}/population_id`,
      ["population"],
    ),
  );
  arr(a.competing_explanations).forEach((item, index) => {
    checkRefs(
      item.supporting_evidence_ids,
      `/competing_explanations/${index}/supporting_evidence_ids`,
      ["evidence"],
    );
    checkRefs(
      item.counter_evidence_ids,
      `/competing_explanations/${index}/counter_evidence_ids`,
      ["evidence"],
    );
  });
  arr(a.links).forEach((item, index) => {
    checkRef(item.from, `/links/${index}/from`);
    checkRef(item.to, `/links/${index}/to`);
  });

  return { issues, idIndex };
}

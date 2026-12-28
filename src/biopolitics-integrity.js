/* Jarbou3i Model — Biopolitical import and semantic integrity gate */
import { biopolitics } from "./biopolitics.js";
import { checkBiopoliticalReferences } from "./biopolitics-references.js";
import { biopoliticsSchemaValidators } from "./biopolitics-schema-validator.js";

export const biopoliticsIntegrity = (function attachBiopoliticalIntegrity(root) {
  "use strict";

  const arr = (value) => (Array.isArray(value) ? value : []);
  const object = (value) =>
    value && typeof value === "object" && !Array.isArray(value) ? value : {};
  const str = (value) =>
    value === null || value === undefined ? "" : String(value);
  const filled = (value) => str(value).trim().length > 0;
  const placeholderPattern =
    /replace\s+with|placeholder|example\s+source|sample\s+source|à\s+remplacer|source\s+d['’]exemple|substitut\s+bloquant|استبدل|مصدر\s+مثال|عنصر\s+نائب/i;

  function issue(code, path, message, severity = "error", details = {}) {
    return { code, path, message, severity, ...details };
  }

  function schemaIssues(errors) {
    return arr(errors).map((error) =>
      issue(
        `SCHEMA_${str(error.keyword).toUpperCase()}`,
        error.instancePath || "/",
        `${error.instancePath || "/"} ${error.message || "is invalid"}`,
        "error",
        { keyword: error.keyword, params: error.params },
      ),
    );
  }

  function prepareReviewableVerification(raw) {
    const candidate = JSON.parse(JSON.stringify(raw));
    const warnings = [];
    arr(candidate?.evidence?.items).forEach((item, index) => {
      if (item?.verification_status !== "verified") return;
      if (filled(item.verified_by) && filled(item.verification_date)) return;

      const traceable =
        filled(item.source_title) &&
        filled(item.source_date) &&
        (filled(item.source_url) || filled(item.source_locator));
      item.verification_status = traceable ? "partially_verified" : "unverified";
      item.verified_by = "";
      item.verification_date = "";
      warnings.push(
        issue(
          "VERIFICATION_PROVENANCE_DOWNGRADED",
          `/evidence/items/${index}/verification_status`,
          `Evidence ${str(item.id).trim() || index + 1} claimed full verification without both verifier identity and verification date; it was downgraded to ${item.verification_status} for review and cannot pass the publication gate.`,
          "warning",
        ),
      );
    });
    return { candidate, warnings };
  }

  function semanticValidate(analysis, options = {}) {
    const BIO = biopolitics;
    const a = object(analysis);
    const draft =
      options.draft === true ||
      ["migrated_draft", "reviewable_generated_draft"].includes(
        a.contract_status,
      );
    const errors = [];
    const warnings = [];
    const references = checkBiopoliticalReferences(a, { draft });
    const { idIndex } = references;
    (draft ? warnings : errors).push(...references.issues);

    arr(a.competing_explanations).forEach((item, index) => {
      if (!draft && item.relevance === "relevant" && !arr(item.falsified_if).length) {
        warnings.push(
          issue(
            "MISSING_EXPLANATION_FALSIFIER",
            `/competing_explanations/${index}/falsified_if`,
            `Relevant explanation ${item.type} requires a falsifier before publication.`,
            "warning",
          ),
        );
      }
      if (!draft && item.relevance === "relevant" && !filled(item.claim)) {
        warnings.push(
          issue(
            "MISSING_EXPLANATION_CLAIM",
            `/competing_explanations/${index}/claim`,
            `Relevant explanation ${item.type} states no claim; say what it explains before publication.`,
            "warning",
          ),
        );
      }
    });

    if (!draft) {
      const exactSet = (actual, expected, path, code) => {
        const unique = new Set(actual);
        const missing = expected.filter((value) => !unique.has(value));
        const duplicates = actual.filter((value, index) => actual.indexOf(value) !== index);
        if (actual.length !== expected.length || missing.length || duplicates.length) {
          errors.push(
            issue(
              code,
              path,
              `Expected each required value exactly once. Missing: ${missing.join(", ") || "none"}; duplicates: ${[...new Set(duplicates)].join(", ") || "none"}.`,
              "error",
              { missing, duplicates: [...new Set(duplicates)] },
            ),
          );
        }
      };
      exactSet(
        arr(a.intervention_assessment?.capture_assessment?.criteria).map(
          (item) => item.criterion,
        ),
        BIO.CAPTURE_CRITERIA,
        "/intervention_assessment/capture_assessment/criteria",
        "CAPTURE_CRITERIA_INCOMPLETE",
      );
      exactSet(
        arr(a.competing_explanations).map((item) => item.type),
        BIO.EXPLANATION_TYPES,
        "/competing_explanations",
        "EXPLANATION_FAMILIES_INCOMPLETE",
      );
      exactSet(
        arr(a.capture_levels).map((item) => item.level),
        BIO.CAPTURE_LEVELS,
        "/capture_levels",
        "CAPTURE_LEVELS_INCOMPLETE",
      );
    }

    const usedEvidence = new Set();
    const rememberEvidence = (values) => arr(values).forEach((id) => usedEvidence.add(id));
    arr(a.mechanisms?.power_modes).forEach((item) => rememberEvidence(item.evidence_ids));
    arr(a.intervention_assessment?.interventions).forEach((item) =>
      rememberEvidence(item.evidence_of_benefit),
    );
    arr(a.intervention_assessment?.capture_assessment?.criteria).forEach((item) =>
      rememberEvidence(item.evidence_ids),
    );
    arr(a.competing_explanations).forEach((item) => {
      rememberEvidence(item.supporting_evidence_ids);
      rememberEvidence(item.counter_evidence_ids);
    });
    arr(a.distribution?.inequality_dimensions).forEach((item) =>
      rememberEvidence(item.evidence_ids),
    );
    arr(a.capture_levels).forEach((item) => rememberEvidence(item.evidence_ids));
    arr(a.international_comparison).forEach((item) =>
      rememberEvidence(item.evidence_ids),
    );
    arr(a.theoretical_comparison).forEach((item) =>
      rememberEvidence(item.evidence_ids),
    );

    let hasUnverifiedEvidence = false;
    arr(a.evidence?.items).forEach((item, index) => {
      const path = `/evidence/items/${index}`;
      const placeholder = biopolitics.isPlaceholderEvidence(item, a);
      const traceable = filled(item.source_url) || filled(item.source_locator);
      const verified = item.verification_status === "verified";
      if (!verified) hasUnverifiedEvidence = true;
      if (filled(item.source_url)) {
        let validSourceUrl = true;
        try {
          const url = new URL(item.source_url);
          if (!["https:", "http:"].includes(url.protocol)) throw new Error("protocol");
        } catch {
          validSourceUrl = false;
          const collection = verified ? errors : warnings;
          collection.push(
            issue(
              "INVALID_SOURCE_URL",
              `${path}/source_url`,
              verified
                ? "Verified evidence requires an absolute HTTP(S) source URL."
                : "Source URL is not an absolute HTTP(S) URL; import is allowed for review, but publication remains blocked.",
              verified ? "error" : "warning",
            ),
          );
        }
        if (!validSourceUrl) hasUnverifiedEvidence = true;
      }
      if (verified && (placeholder || !traceable)) {
        errors.push(
          issue(
            "UNTRACEABLE_VERIFIED_EVIDENCE",
            path,
            "Evidence marked verified cannot use a placeholder and needs a URL or precise locator.",
          ),
        );
      }
      if (verified && ["mismatched", "unknown"].includes(item.claim_source_fit)) {
        errors.push(
          issue(
            "UNJUSTIFIED_VERIFIED_EVIDENCE",
            `${path}/claim_source_fit`,
            "Verified evidence requires a direct, indirect, or context-only claim/source fit assessment.",
          ),
        );
      }
      if (placeholder || !traceable || !verified) {
        warnings.push(
          issue(
            "EVIDENCE_NOT_PUBLICATION_READY",
            path,
            "Evidence is placeholder, untraceable, or not fully verified.",
            "warning",
            // Traceable, real evidence that only awaits the user's own review.
            { review_only: !placeholder && traceable },
          ),
        );
      }
      // The no-source prompt asks for a placeholder record that nothing cites.
      if (!placeholder && !usedEvidence.has(item.id)) {
        warnings.push(
          issue(
            "UNREFERENCED_EVIDENCE",
            `${path}/id`,
            `Evidence ${item.id} is not cited by an assessed claim.`,
            "warning",
          ),
        );
      }
      if (item.epistemic_type === "quantitative_estimate") {
        for (const field of [
          "sample_size",
          "measurement_validity",
          "causal_identification",
          "missing_data",
          "selection_effects",
          "relevant_comparison",
        ]) {
          if (!filled(item[field])) {
            warnings.push(
              issue(
                "QUANTITATIVE_METADATA_MISSING",
                `${path}/${field}`,
                `Quantitative evidence requires ${field} before publication.`,
                "warning",
              ),
            );
          }
        }
      }
    });
    if (
      !draft &&
      a.self_audit?.statistics_quotations_verified === "pass" &&
      hasUnverifiedEvidence
    ) {
      warnings.push(
        issue(
          "SELF_AUDIT_VERIFICATION_CONTRADICTION",
          "/self_audit/statistics_quotations_verified",
          "The verification audit cannot pass while evidence remains unverified; import is allowed for review, but publication remains blocked.",
          "warning",
        ),
      );
    }

    if (draft) {
      const generated = a.contract_status === "reviewable_generated_draft";
      warnings.unshift(
        issue(
          generated
            ? "GENERATED_DRAFT_NOT_CANONICAL"
            : "MIGRATED_DRAFT_NOT_CANONICAL",
          "/contract_status",
          generated
            ? "This AI-generated draft preserves recoverable analytical material but stays a draft until its structural and semantic gaps are resolved."
            : "This migrated draft preserves legacy material but is not yet a complete Biopolitical 2.1 analysis.",
          "warning",
        ),
      );
    }
    return { valid: errors.length === 0, errors, warnings, idIndex };
  }

  function validateImport(raw) {
    const BIO = biopolitics;
    const validators = biopoliticsSchemaValidators;
    if (!BIO || !validators) {
      return {
        ok: false,
        state: "runtime_error",
        canonical: false,
        errors: [
          issue(
            "VALIDATOR_UNAVAILABLE",
            "/",
            "The Biopolitical format check is unavailable.",
          ),
        ],
        warnings: [],
      };
    }
    const nonPortableCitationCount =
      BIO.countNonPortableCitationMarkers?.(raw) || 0;
    const routed = BIO.route(raw);
    if (!routed.supported) {
      return {
        ok: false,
        state: routed.kind,
        canonical: false,
        errors: [
          routed.kind === "legacy"
            ? issue(
                "LEGACY_CONTRACT",
                "/schema_version",
                "This answer uses the old six-layer Biopolitical format, which is no longer imported. Generate a new prompt and ask the AI again.",
              )
            : issue(
                "UNSUPPORTED_CONTRACT",
                "/schema_version",
                `Unsupported Biopolitical format: ${routed.analysis_contract || "missing"} / ${routed.schema_version || "missing"}.`,
              ),
        ],
        warnings: [],
      };
    }

    let candidate = raw;
    const state = routed.kind;
    const verificationRepair = prepareReviewableVerification(candidate);
    candidate = verificationRepair.candidate;
    const draft = ["migrated_draft", "generated_draft"].includes(state);
    const schemaValidator =
      state === "generated_draft"
        ? validators.generatedDraft
        : draft
          ? validators.migratedDraft
          : validators.canonical;
    const schemaValid = schemaValidator(candidate);
    if (!schemaValid) {
      return {
        ok: false,
        state,
        canonical: false,
        errors: schemaIssues(schemaValidator.errors),
        warnings: [],
      };
    }
    const normalized = BIO.normalize(candidate);
    const semantic = semanticValidate(normalized, { draft });
    semantic.warnings.unshift(...verificationRepair.warnings);
    if (nonPortableCitationCount) {
      semantic.warnings.unshift(
        issue(
          "NON_PORTABLE_CITATION_MARKERS_REMOVED",
          "/",
          `${nonPortableCitationCount} assistant-interface citation marker${nonPortableCitationCount === 1 ? " was" : "s were"} removed. Canonical evidence IDs and source URLs remain authoritative.`,
          "warning",
          { count: nonPortableCitationCount },
        ),
      );
    }
    if (semantic.valid) {
      for (const warning of semantic.warnings) {
        const invalidUrl = warning.path.match(
          /^\/evidence\/items\/(\d+)\/source_url$/,
        );
        if (warning.code === "INVALID_SOURCE_URL" && invalidUrl) {
          normalized.evidence.items[Number(invalidUrl[1])].source_url = "";
        }
        if (warning.code === "SELF_AUDIT_VERIFICATION_CONTRADICTION") {
          normalized.self_audit.statistics_quotations_verified = "concern";
        }
      }
    }
    return {
      ok: semantic.valid,
      state,
      canonical: !draft && semantic.valid,
      analysis: semantic.valid ? normalized : null,
      errors: semantic.errors,
      warnings: semantic.warnings,
    };
  }

  return root.Jarbou3iBiopoliticsIntegrity = Object.freeze({
    validateImport,
    semanticValidate,
    placeholderPattern,
  });
})(typeof window !== "undefined" ? window : globalThis);

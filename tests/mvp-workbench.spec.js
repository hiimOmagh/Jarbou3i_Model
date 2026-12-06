import { test, expect } from "@playwright/test";

test.describe("Jarbou3i 0.1.0 v11 workbench end-to-end flows", () => {
  test("Topic Starters populate topic, lens, live prompt, and supplied sources", async ({ page }) => {
    await page.goto("./");
    await page.locator("#langEn").click();
    await page.locator('[data-starter-id="semi"]').click();
    await expect(page.locator("#inpTopic")).toHaveValue(/European & Mediterranean semiconductor/i);
    await expect(page.locator("input[name='lensChoice'][value='strategic']")).toBeChecked();
    await expect(page.locator("#promptOut")).toContainText("SOURCE_MODE=conceptual");

    await page.locator("details.j-more-opts summary").click();
    await page.locator("#selAnalysisLang").selectOption("en");
    await page.locator("#langFr").click();
    await expect(page.locator("#selAnalysisLang")).toHaveValue("en");
    await page.locator("#langEn").click();
    await page.locator("input[name='srcAccess'][value='provided']").check();
    await expect(page.locator("#promptOut")).toContainText("SOURCE_MODE=supplied");
    await expect(page.locator("#promptOut")).toContainText("UNTRUSTED_ANALYSIS_MATERIAL_JSON");
    await expect(page.locator(".j-source-row")).toHaveCount(0);
    await page.locator("#btnAddSrc").click();
    await page.locator("#sourceTitle0").fill("My supplied regulation");
    await page.locator("#sourceUrl0").fill("https://eur-lex.europa.eu/");
    await page.locator("#sourceExcerpt0").fill("My supplied excerpt");
    await expect(page.locator("#promptOut")).toContainText("My supplied regulation");
    await expect(page.locator("#promptOut")).toContainText("https://eur-lex.europa.eu/");
    await expect(page.locator("#promptOut")).toContainText("My supplied excerpt");

    await page.locator('[data-starter-id="health"]').click();
    await expect(page.locator("input[name='lensChoice'][value='biopolitical']")).toBeChecked();
    await expect(page.locator("#promptOut")).toContainText("LENS: Biopolitics");
    await expect(page.locator("#promptOut")).toContainText("SOURCE_MODE=supplied");
  });

  test("validates short topic and switches cleanly between Strategic 6-station and Biopolitics 9-station maps", async ({ page }) => {
    await page.goto("./");
    await page.locator("#langEn").click();
    await page.locator("#inpTopic").fill("hi");
    await page.locator("#btnCopyPrompt").click();
    await expect(page.locator("#inpTopic")).toHaveAttribute("aria-invalid", "true");

    await page.locator("#btnSeeExample").click();
    await expect(page.locator("#phaseNav [data-phase='2']")).toHaveAttribute("aria-current", "step");
    await expect(page.locator(".j-map-line[data-vertical='false'] .j-map-station")).toHaveCount(6);

    await page.locator("#btnAskOwn").click();
    await expect(page.locator("#phaseNav [data-phase='1']")).toHaveAttribute("aria-current", "step");
    await page.locator("input[name='lensChoice'][value='biopolitical']").check();
    await page.locator("#btnSeeExample").click();
    await expect(page.locator(".j-map-line[data-vertical='true'] .j-map-station")).toHaveCount(9);
  });

  test("imports tolerant JSON, stages 1-pass repair without auto-verifying, supports safe waive exit and Phase 3 sign-off", async ({ page }) => {
    await page.goto("./");
    await page.locator("#langEn").click();

    const proseWrapped = [
      "Here is the structured analysis:",
      "```json",
      "{",
      '  // leading comment',
      '  "analysis_lens": "strategic",',
      '  "language": "en",',
      '  "subject": { "title": "Port Concession", "thesis": "Tariffs shift burden to consumers." },',
      '  "layers": [{ "id": "interests", "records": [{ "id": "I1", "title": "Port Revenue", "detail": "Fee capture.", "refs": ["E1"], }] }],',
      '  "connections": [{ "from": "interests", "to": "actors", "note": "Revenue funds agency" }],',
      '  "sources": [{ "id": "E1", "title": "Port Audit Report", "url": null, "date": "2026-01-10" }],',
      "}",
      "```",
    ].join("\n");

    await page.locator("#inpAnswer").fill(proseWrapped);
    await page.locator("#btnRunImport").click();
    await expect(page.locator("#phaseNav [data-phase='2']")).toHaveAttribute("aria-current", "step");
    await expect(page.locator(".j-status[data-tone='warn']")).toContainText("1 source(s) need checking");

    // 1-pass repair stages proposedUrl but NEVER auto-verifies.
    await page.locator("#btnOpenRepair").click();
    await expect(page.locator("#repairDialog")).toBeVisible();
    await page.locator("#inpRepairPatch").fill(JSON.stringify({
      evidence_updates: [{ id: "E1", url: "https://example.org/port-audit-2026", date: "2026-02-01" }],
    }));
    await page.locator("#btnApplyRepair").click();
    await expect(page.locator("#repairDialog")).toBeHidden();

    await page.locator('[data-tab="evidence"]').click();
    await expect(page.locator(".j-ev-card")).toContainText("AI-proposed URL");
    await expect(page.locator(".j-ev-card")).toContainText("Needs check");

    // Phase 3 sign-off is locked until evidence blockers are settled.
    await page.locator("#btnGoP3").click();
    await expect(page.locator("#btnSignoff")).toBeDisabled();
    await expect(page.locator("#btnDlVerified")).toBeDisabled();

    // Waiving the only source keeps sign-off locked.
    await page.locator("#phaseNav [data-phase='2']").click();
    await page.locator('[data-tab="evidence"]').click();
    await page.locator('[data-ev-act$=":waived"]').click();
    await expect(page.locator(".j-ev-card")).toContainText("Unsourced claim");
    await page.locator("#btnGoP3").click();
    await expect(page.locator("#btnSignoff")).toBeDisabled();

    await page.locator("#phaseNav [data-phase='2']").click();
    await page.locator('[data-tab="evidence"]').click();
    await page.locator("[data-ev-verify]").click();
    await page.locator("#btnInspVerify").click();
    await page.locator("#btnGoP3").click();
    await expect(page.locator("#btnSignoff")).toBeEnabled();
    await page.locator("#btnSignoff").click();
    await expect(page.locator("#btnDlVerified")).toBeEnabled();
    await expect(page.locator("#btnDlJson")).toBeEnabled();
  });

  test("supports Conceptual Analysis mode cleanly without forcing fake links", async ({ page }) => {
    await page.goto("./");
    await page.locator("#langEn").click();
    await page.locator("details.j-more-opts summary").click();
    await page.locator("input[name='srcAccess'][value='none']").check();
    await page.locator("#inpAnswer").fill(JSON.stringify({
      analysis_lens: "strategic",
      language: "en",
      subject: { title: "Pure Framework Question", thesis: "Structural framing test." },
      layers: [{ id: "interests", records: [{ id: "I1", title: "Incentive", detail: "Baseline framing." }] }],
      sources: [],
    }));
    await page.locator("#btnRunImport").click();
    await expect(page.locator(".j-status[data-tone='signal']")).toContainText("Conceptual analysis");
    await page.locator("#btnGoP3").click();
    await expect(page.locator("#btnDlDraft")).toBeEnabled();
    await expect(page.locator("#btnDlJson")).toBeEnabled();
  });
});

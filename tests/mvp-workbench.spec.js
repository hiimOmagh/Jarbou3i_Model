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
    const status = page.locator(".j-glance-head .j-status");
    await expect(status).toHaveText("Checks before verified export (1)");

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
    await expect(status).toHaveText("Checks before verified export (1)");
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

  test("keeps a missing source reference as an unsourced claim across reload", async ({ page }) => {
    await page.goto("./");
    await page.locator("#langEn").click();
    await page.locator("#inpAnswer").fill(JSON.stringify({
      analysis_lens: "strategic",
      language: "en",
      subject: { title: "Port concession" },
      layers: [{ id: "interests", records: [{ id: "I1", title: "Port revenue", refs: ["E1", "E9"] }] }],
      sources: [{ id: "E1", title: "Port audit", url: "https://example.org/port-audit" }],
    }));
    await page.locator("#btnRunImport").click();

    const showEvidence = () => page.getByRole("tab", { name: /^Evidence/ }).click();
    const missing = page.locator(".j-ev-card").filter({ hasText: "E9" });
    const signoff = page.locator("#btnSignoff");
    await expect(page.getByRole("status").filter({ hasText: "Some references point to missing sources" })).toBeVisible();
    await showEvidence();
    await expect(missing.getByText("Source missing", { exact: true })).toBeVisible();

    await page.locator('[data-ev-verify="E1"]').click();
    await page.locator("#btnInspVerify").click();
    await expect(page.locator(".j-glance-head .j-status")).toHaveText("Checks before verified export (1)");

    await page.locator("#btnOpenRepair2").click();
    await expect(page.locator("#repairDialog pre")).toContainText("E9");
    await page.locator("#btnCancelRepair").click();
    await page.locator("#btnGoP3").click();
    await expect(signoff).toBeDisabled();

    await page.locator("#phaseNav [data-phase='2']").click();
    await page.locator("#tabCaseBtn").click();
    const expectMissingChip = async (chip) => {
      await expect(chip).toHaveAttribute("data-kind", "evidence-missing");
      await expect(chip).toHaveCSS("border-top-style", "dashed");
      await expect(chip).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    };
    await expectMissingChip(page.locator(".j-record-actions").getByText("[E9] Source missing"));
    await expect(page.locator(".j-record-actions").getByRole("button", { name: /E9/ })).toHaveCount(0);
    await page.locator(".j-record-actions [data-open-rec]").click();
    await expectMissingChip(page.locator("#inspectorDialog").getByText("[E9] Source missing"));
    await page.locator("#btnInspOk").click();
    await showEvidence();
    await missing.getByRole("button", { name: "Keep as unsourced claim" }).click();
    await expect(missing.getByText("Unsourced claim", { exact: true })).toBeVisible();
    await page.locator("#btnGoP3").click();
    await expect(signoff).toBeDisabled();

    await page.reload();
    await showEvidence();
    await expect(missing.getByText("Unsourced claim", { exact: true })).toBeVisible();
    await page.locator("#btnGoP3").click();
    await expect(signoff).toBeDisabled();
    const [download] = await Promise.all([page.waitForEvent("download"), page.locator("#btnDlDraft").click()]);
    expect(download.suggestedFilename()).toMatch(/-draft.html$/);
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
      layers: [{ id: "interests", records: [{ id: "I1", title: "Incentive", detail: "Baseline framing.", refs: ["E1"] }] }],
      sources: [],
      audit: [{ id: "N1", title: "Review the framing" }],
    }));
    await page.locator("#btnRunImport").click();
    await expect(page.locator(".j-status[data-tone='signal']")).toContainText("Conceptual analysis");
    await expect(page.getByRole("status").filter({ hasText: "Some references point to missing sources" })).toHaveCount(0);
    await expect(page.locator("#btnOpenRepair")).toHaveCount(0);
    const caseRef = page.locator(".j-record-actions").getByText("[E1]", { exact: true });
    await expect(caseRef).toBeVisible();
    await expect(caseRef).not.toHaveAttribute("data-kind", /evidence/);
    await page.locator(".j-record-actions [data-open-rec]").click();
    const inspectorRef = page.locator("#inspectorDialog").getByText("[E1]", { exact: true });
    await expect(inspectorRef).toBeVisible();
    await expect(inspectorRef).not.toHaveAttribute("data-kind", /evidence/);
    await page.locator("#btnInspOk").click();
    await expect(page.locator("#tabEvBtn")).toHaveText("Evidence & notes (1)");
    await page.locator("#tabEvBtn").click();
    await expect(page.locator("#btnOpenRepair2")).toHaveCount(0);
    await page.locator("[data-note-toggle]").click();
    await expect(page.locator("#tabEvBtn")).toHaveText("Evidence & notes");
    await page.locator("#btnGoP3").click();
    await expect(page.locator("#btnDlDraft")).toBeEnabled();
    await expect(page.locator("#btnDlJson")).toBeEnabled();
  });

  test("long evidence IDs reflow in the Biopolitics case, evidence, and connection inspector", async ({ page }) => {
    const sourceId = "E" + "1".repeat(199);
    await page.setViewportSize({ width: 320, height: 720 });
    await page.goto("./");
    await page.locator("#langEn").click();
    await page.locator("#inpAnswer").fill(JSON.stringify({
      analysis_lens: "biopolitical",
      language: "en",
      subject: { title: "Access to public services" },
      layers: [
        { id: "framing", records: [{ id: "F1", title: "Service access", refs: [sourceId] }] },
        { id: "actors", records: [{ id: "A1", title: "Local authorities" }] },
      ],
      connections: [{ from: "F1", to: "A1", note: "Access is administered locally." }],
      sources: [{ id: sourceId, title: "Public services report" }],
    }));
    await page.locator("#btnRunImport").click();
    await expect(page.locator("[data-open-ev]")).toContainText(sourceId);
    const noOverflow = () => expect.poll(() => page.evaluate(() =>
      document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1,
    )).toBe(true);
    await noOverflow();

    await page.locator('[data-tab="evidence"]').click();
    await expect(page.locator(".j-ev-card .j-rec-id")).toHaveText(sourceId);
    await noOverflow();

    await page.locator('[data-tab="connections"]').click();
    await page.locator(".j-conn-mobile-rail button").click();
    const reference = page.locator("#inspectorDialog [data-insp-ev]");
    await expect(reference).toContainText(sourceId);
    expect(await reference.evaluate((button) => button.scrollWidth <= button.clientWidth + 1)).toBe(true);
  });
});

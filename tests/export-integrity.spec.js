import { test, expect } from "@playwright/test";
import fs from "node:fs/promises";
import { buildSeededCase } from "../scripts/gate0-benchmark.mjs";

const json = async (file) => JSON.parse(await fs.readFile(new URL(file, import.meta.url), "utf8"));
const { cases } = await json("../docs/benchmarks/gate-0/case-manifest.json");
const seeded = (lens) => buildSeededCase(cases.find((item) => item.lens === lens));

async function importAnalysis(page, raw) {
  await page.locator("#phaseNav [data-phase='1']").click();
  await page.locator("#inpAnswer").fill(JSON.stringify(raw));
  await page.locator("#btnRunImport").click();
  await expect(page.locator("#phaseNav [data-phase='2']")).toHaveAttribute("aria-current", "step");
}

// Verifies every source and resolves every note the way a reviewer would.
async function completeReview(page) {
  await page.locator('[data-tab="evidence"]').click();
  // A verified source loses its button, so the first one left is always the next to check.
  for (let left = await page.locator("[data-ev-verify]").count(); left > 0; left -= 1) {
    await page.locator("[data-ev-verify]").first().click();
    await page.locator("#inpEvUrl").fill("https://example.org/source");
    await page.locator("#btnInspVerify").click();
    await expect(page.locator("#inspectorDialog")).not.toHaveAttribute("open", "");
    await expect(page.locator("[data-ev-verify]")).toHaveCount(left - 1);
  }
  const notes = await page.locator("[data-note-toggle]").count();
  for (let index = 0; index < notes; index += 1) await page.locator("[data-note-toggle]").nth(index).click();
}

async function expectLocked(page) {
  await page.locator("#btnGoP3").click();
  await expect(page.locator("#btnSignoff")).toBeDisabled();
  await expect(page.locator("#btnDlVerified")).toBeDisabled();
  await expect(page.locator("#btnDlJson")).toBeDisabled();
  await expect(page.locator("#btnDlDraft")).toBeEnabled();
}

test("a Strategic file with a broken link stays a draft until the file is corrected", async ({ page }, testInfo) => {
  await page.goto("./");
  await page.locator("#langEn").click();
  const broken = seeded("strategic");
  await importAnalysis(page, broken);
  await expect(page.locator("#brokenReferences")).toContainText("R404");
  await completeReview(page);
  await expectLocked(page);
  await expect(page.locator("#brokenReferences")).toContainText("R404");

  const [download] = await Promise.all([page.waitForEvent("download"), page.locator("#btnDlDraft").click()]);
  const file = testInfo.outputPath("draft.html");
  await download.saveAs(file);
  expect(await fs.readFile(file, "utf8")).toContain('data-publication-gate="needs_check"');

  await page.reload();
  await expect(page.locator("#brokenReferences")).toContainText("R404");
  await expectLocked(page);

  // The same file with its link pointing at a real record.
  const fixed = JSON.parse(JSON.stringify(broken).replaceAll('"R404"', JSON.stringify(broken.results[0].id)));
  fixed.analysis_id = "strategic-corrected";
  await importAnalysis(page, fixed);
  await expect(page.locator("#brokenReferences")).toHaveCount(0);
  await completeReview(page);
  await page.locator("#btnGoP3").click();
  await expect(page.locator("#btnDlVerified")).toBeDisabled();
  await page.locator("#btnSignoff").click();
  await expect(page.locator("#btnDlVerified")).toBeEnabled();
  await expect(page.locator("#btnDlJson")).toBeEnabled();
});

test("a Biopolitical file citing a missing source cannot be signed off", async ({ page }) => {
  await page.goto("./");
  await page.locator("#langEn").click();
  await importAnalysis(page, seeded("biopolitical"));
  await completeReview(page);
  await expect(page.locator("main")).toContainText("E404");
  await expectLocked(page);
});

for (const [lang, label] of [["en", "Not provided"], ["fr", "Non fourni"], ["ar", "غير متوفر"]]) {
  test(`missing method, limits and counter-evidence are shown as missing in ${lang}`, async ({ page }) => {
    await page.goto("./");
    await page.locator(`#lang${lang[0].toUpperCase()}${lang[1]}`).click();
    await importAnalysis(page, {
      analysis_lens: "strategic",
      language: lang,
      subject: { title: "Port fees" },
      layers: [{ id: "interests", records: [{ id: "I1", title: "Revenue", refs: ["E1"] }] }],
      sources: [{ id: "E1", title: "Audit", url: "https://example.org/audit" }],
    });
    await page.locator('[data-tab="evidence"]').click();
    await expect(page.locator(".j-ev-facts dd")).toHaveText([label, label, label]);
    await page.locator("[data-ev-verify]").click();
    await expect(page.locator("#inspBody")).toContainText(label);
  });
}

for (const lens of ["strategic", "biopolitical"]) {
  test(`${lens}: unsourced claims stay draft-only after reload`, async ({page}) => {
    await page.goto("./");
    await page.locator("#langEn").click();
    await importAnalysis(page, {
      analysis_lens: lens, language: "en", subject: {title: "Port"},
      layers: [{id: lens === "strategic" ? "interests" : "framing", records: [
        {id: "I1", title: {en: "Revenue", ar: "Revenue", fr: "Revenue"}, refs: []},
      ]}],
      sources: [{id: "E1", title: "Audit", url: "https://example.org/audit"}, {id: "E2", title: "Unconfirmed"}],
    });
    await expect(page.locator("#unsourcedClaims")).toContainText("I1");
    await expect(page.locator("#unsourcedClaims")).toContainText("Revenue");
    await page.locator('[data-tab="evidence"]').click();
    await page.locator('[data-ev-verify="E1"]').click();
    await page.locator("#btnInspVerify").click();
    await page.locator('[data-ev-act="E2:waived"]').click();
    await expect(page.locator("main")).toContainText("“Keep as unsourced claim” keeps the claim in the draft. It does not unlock the Verified Report.");
    await expectLocked(page);
    await page.reload();
    await expectLocked(page);
    const [download] = await Promise.all([page.waitForEvent("download"), page.locator("#btnDlDraft").click()]);
    expect(download.suggestedFilename()).toMatch(/-draft.html$/);
  });
}

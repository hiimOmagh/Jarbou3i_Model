import { expect, test } from "@playwright/test";
import fs from "node:fs/promises";
import { BIOPOLITICAL_FINDING, CONTEXT, STRATEGIC_FINDING, TOPIC, lensFixture } from "./helpers/lens-interchange.js";

const phase = (page, step) => page.locator(`#phaseNav [data-phase="${step}"]`);
const radio = (page, lens) => page.locator(`#lensSeg [data-lens-option="${lens}"]`);

async function importAnswer(page, answer) {
  await page.locator("#inpAnswer").fill(JSON.stringify(answer));
  await page.locator("#btnRunImport").click();
  await expect(phase(page, 2)).toHaveAttribute("aria-current", "step");
}

async function verifySource(page) {
  await page.locator("#tabEvBtn").click();
  await page.locator('[data-ev-verify="E1"]').click();
  await page.locator("#btnInspVerify").click();
  await expect(page.locator("#inspectorDialog")).toBeHidden();
}

test.beforeEach(async ({ page }) => {
  await page.goto("./");
  await page.locator("#langEn").click();
  await importAnswer(page, lensFixture());
});

test("the handoff resumes on reload and each lens has its own gate", async ({ page }) => {
  await verifySource(page);
  await page.locator("#btnGoP3").click();
  await page.locator("#btnSignoff").click();
  await expect(page.locator("#btnDlVerified")).toBeEnabled();
  await phase(page, 2).click();

  await page.getByRole("button", { name: "Run other lens: Biopolitics" }).click();
  await expect(phase(page, 1)).toHaveAttribute("aria-current", "step");
  await page.reload();
  await expect(page.locator("#inpTopic")).toHaveValue(TOPIC);
  await expect(page.locator("#inpContext")).toHaveValue(CONTEXT);
  await expect(page.locator('input[name="lensChoice"][value="biopolitical"]')).toBeChecked();
  await expect(page.locator("#lensHandoffNote")).toBeVisible();
  await importAnswer(page, lensFixture("biopolitical"));

  const strategic = radio(page, "strategic");
  const bio = radio(page, "biopolitical");
  await expect(page.getByRole("radiogroup", { name: "Analysis lens" })).toBeVisible();
  await expect(strategic).toHaveAttribute("data-gate", "approved");
  await expect(bio).toHaveAttribute("aria-checked", "true");
  await expect(bio).toHaveAttribute("data-gate", "needs_check");
  await expect(strategic).toHaveAttribute("tabindex", "-1");
  const fold = page.locator(".j-partner-fold");
  await expect(fold.locator(".j-partner-body")).toBeHidden();
  await fold.getByText("What the other lens adds").click();
  await expect(fold.getByText(STRATEGIC_FINDING)).toBeVisible();

  await page.locator("#tabEvBtn").click();
  await page.locator('[data-ev-act="E1:waived"]').click();
  await expect(page.locator('[data-ev-verify="E1"]')).toBeVisible();
  await page.locator("#btnGoP3").click();
  await expect(page.locator("#btnSignoff")).toBeDisabled();
  await phase(page, 2).click();
  await verifySource(page);
  await expect(bio).toHaveAttribute("data-gate", "eligible");

  await bio.press("ArrowLeft");
  await expect(strategic).toHaveAttribute("aria-checked", "true");
  await expect(strategic).toBeFocused();
  await expect(bio).toHaveAttribute("data-gate", "eligible");
  await page.locator("#tabEvBtn").click();
  await page.locator('[data-ev-act="E1:unverified"]').click();
  await expect(strategic).toHaveAttribute("data-gate", "needs_check");
  await expect(bio).toHaveAttribute("data-gate", "eligible");
  await fold.getByText("What the other lens adds").click();
  await expect(fold.getByText(BIOPOLITICAL_FINDING)).toBeVisible();
  await fold.getByRole("button", { name: "Switch to Biopolitics" }).click();
  await expect(bio).toHaveAttribute("aria-checked", "true");
  await expect(bio).toBeFocused();
});

test("the paired controls work in Arabic RTL and French dark mode", async ({ page }) => {
  await page.locator("#btnRunOtherLens").click();
  await importAnswer(page, lensFixture("biopolitical"));
  await page.locator("#langAr").click();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.getByRole("radiogroup", { name: "زاوية التحليل" })).toBeVisible();
  await radio(page, "biopolitical").press("ArrowRight");
  await expect(radio(page, "strategic")).toHaveAttribute("aria-checked", "true");
  await page.locator("#langFr").click();
  await expect(page.getByRole("radiogroup", { name: "Angle d’analyse" })).toBeVisible();
  await page.locator("#btnMenu").click();
  await page.locator("#btnThemeDark").click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.locator(".j-partner-fold").getByText("Ce que l’autre angle apporte")).toBeVisible();
  const problems = await page.evaluate(async () => {
    const { checkContracts } = await import("./src/ui/contracts.js");
    return checkContracts(document.getElementById("lensInterchange"));
  });
  expect(problems).toEqual([]);
});

test("switching protects an Ask draft, and a deleted partner can be restored from its bundle", async ({ page }) => {
  await page.locator("#btnRunOtherLens").click();
  await importAnswer(page, lensFixture("biopolitical"));
  const strategic = radio(page, "strategic");
  const bio = radio(page, "biopolitical");
  await expect(strategic).toHaveAttribute("aria-checked", "false");

  await phase(page, 1).click();
  await page.locator("#inpAnswer").fill('{"draft":"keep this"}');
  await phase(page, 2).click();
  await strategic.click();
  await expect(page.locator("#btnKeepLens")).toBeFocused();
  await page.locator("#btnKeepLens").click();
  await expect(bio).toHaveAttribute("aria-checked", "true");
  await phase(page, 1).click();
  await expect(page.locator("#inpAnswer")).toHaveValue('{"draft":"keep this"}');
  await phase(page, 2).click();
  await strategic.click();
  await page.locator("#btnConfirmLens").click();
  await expect(strategic).toHaveAttribute("aria-checked", "true");

  await page.locator("#btnCases").click();
  const dialog = page.locator("#casesDialog");
  const partner = dialog.locator('[data-case-id][data-lens="biopolitical"]');
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    partner.locator('[data-case-action="export"]').click(),
  ]);
  const bundlePath = test.info().outputPath("paired-workspace.json");
  await download.saveAs(bundlePath);
  expect(JSON.parse(await fs.readFile(bundlePath, "utf8")).workspace.metadata.pairId).toBeTruthy();
  await partner.locator('[data-case-action="delete"]').click();
  await partner.locator('[data-case-action="confirm"]').click();
  await expect(partner).toHaveCount(0);
  await dialog.locator("#btnDoneCases").click();
  await expect(page.locator("#btnRunOtherLens")).toBeVisible();
  await expect(page.locator(".j-partner-fold")).toHaveCount(0);

  await page.locator("#btnCases").click();
  await dialog.locator("#inpBundleFile").setInputFiles(bundlePath);
  await expect(dialog.locator("#casesFeedback")).toHaveAttribute("data-state", "success");
  await dialog.locator("#btnDoneCases").click();
  await expect(strategic).toHaveAttribute("aria-checked", "true");
  await expect(bio).toHaveAttribute("data-gate", "needs_check");
});

test("abandoning a handoff or importing an unrelated answer leaves cases unpaired", async ({ page }) => {
  await page.locator("#btnRunOtherLens").click();
  await page.locator("#btnCancelLensHandoff").click();
  await page.reload();
  await expect(page.locator("#btnRunOtherLens")).toBeVisible();

  await page.locator("#btnRunOtherLens").click();
  const unrelated = lensFixture("biopolitical");
  unrelated.subject.title = "Local housing";
  await importAnswer(page, unrelated);
  await expect(page.locator("#btnCases")).toHaveAttribute("data-case-count", "2");
  await expect(page.locator("#lensSeg")).toHaveCount(0);

  await page.locator("#btnRunOtherLens").click();
  await page.locator("#inpTopic").fill("A different case");
  await expect(page.locator("#lensHandoffNote")).toHaveCount(0);
  await importAnswer(page, { ...lensFixture(), subject: { title: "A different case" } });
  await expect(page.locator("#btnCases")).toHaveAttribute("data-case-count", "3");
  await expect(page.locator("#lensSeg")).toHaveCount(0);
});

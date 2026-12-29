import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import fs from "node:fs/promises";
import { BIOPOLITICAL_FINDING, CONTEXT, STRATEGIC_FINDING, TOPIC, importAnswer, lensFixture, phase, radio } from "./helpers/lens-interchange.js";
import { seedCases } from "./helpers/saved-cases.js";

const locales = [
  { lang: "ar", dir: "rtl", group: "زاوية التحليل", fold: "ما الذي تضيفه الزاوية الأخرى؟" },
  { lang: "en", dir: "ltr", group: "Analysis lens", fold: "What the other lens adds" },
  { lang: "fr", dir: "ltr", group: "Angle d’analyse", fold: "Ce que l’autre angle apporte" },
];
const viewports = [{ width: 1280, height: 900 }, { width: 375, height: 800 }];
const wcagTags = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

test.use({ reducedMotion: "reduce" });

async function audit(page, state) {
  const overflow = await page.evaluate(() => {
    const root = document.documentElement;
    const sheet = document.querySelector("#casesDialog[open]");
    return [root, sheet, sheet?.querySelector(".j-dialog-body")].filter(Boolean)
      .filter((element) => element.scrollWidth > element.clientWidth)
      .map((element) => ({ element: element.id || element.localName, scroll: element.scrollWidth, client: element.clientWidth }));
  });
  expect.soft(overflow, `${state} horizontal overflow`).toEqual([]);

  const { violations } = await new AxeBuilder({ page }).withTags(wcagTags).analyze();
  const findings = violations.map(({ id, impact, nodes }) => ({ id, impact, targets: nodes.map(({ target }) => target) }));
  expect.soft(findings, `${state} Axe violations`).toEqual([]);
}

async function checkSavedCases(page) {
  const ids = await seedCases(page);
  const header = page.locator("#btnCases");
  const dialog = page.locator("#casesDialog");
  const search = dialog.locator("#inpCasesSearch");
  const rows = dialog.locator("[data-case-id]");
  const reviewed = dialog.locator(`[data-case-id="${ids.reviewed}"]`);
  const draft = dialog.locator(`[data-case-id="${ids.draft}"]`);

  await header.click();
  await expect(dialog).toBeVisible();
  await expect(search).toBeFocused();
  await expect(rows).toHaveCount(2);
  await audit(page, "saved cases");

  await search.fill("shipping");
  await expect(rows).toHaveCount(1);
  await expect(reviewed).toBeVisible();
  await search.clear();
  await dialog.locator('#casesLensFilters [data-case-filter="biopolitical"]').click();
  await expect(rows).toHaveCount(1);
  await expect(draft).toBeVisible();
  await dialog.locator('#casesGateFilters [data-case-filter="approved"]').click();
  await expect(dialog.locator("#casesEmpty")).toBeVisible();
  await dialog.locator('#casesLensFilters [data-case-filter="all"]').click();
  await expect(rows).toHaveCount(1);
  await reviewed.locator('[data-case-action="open"]').click();
  await expect(dialog).toBeHidden();
  await expect(phase(page, 2)).toHaveAttribute("aria-current", "step");
  await expect(page.locator("#mainContent")).toContainText("Regional trade");

  await header.click();
  await expect(reviewed).toHaveAttribute("data-active", "true");
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    reviewed.locator('[data-case-action="export"]').click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/-bundle\.json$/);
  const bundlePath = test.info().outputPath(download.suggestedFilename());
  await download.saveAs(bundlePath);
  const bundle = JSON.parse(await fs.readFile(bundlePath, "utf8"));
  expect(bundle.workspace.workspace_id).toBe(ids.reviewed);
  expect(bundle.workspace.metadata.workbench_review.approved).toBe(true);

  const deleteCase = reviewed.locator('[data-case-action="delete"]');
  await deleteCase.click();
  await expect(reviewed.locator("[data-case-confirm]")).toBeVisible();
  await audit(page, "delete confirmation");
  await reviewed.locator('[data-case-action="cancel"]').click();
  await expect(reviewed.locator("[data-case-confirm]")).toHaveCount(0);
  await deleteCase.click();
  await reviewed.locator('[data-case-action="confirm"]').click();
  await expect(reviewed).toHaveCount(0);
  await expect(header).toHaveAttribute("data-case-count", "1");

  const [filePicker] = await Promise.all([
    page.waitForEvent("filechooser"),
    dialog.locator("#btnImportCase").click(),
  ]);
  await filePicker.setFiles(bundlePath);
  await expect(dialog.locator("#casesFeedback")).toHaveAttribute("data-message", "casesImported");
  await expect(rows).toHaveCount(2);
  await expect(reviewed).toHaveAttribute("data-gate", "needs_check");
  await dialog.locator("#btnDoneCases").click();
  await expect(dialog).toBeHidden();
}

async function checkLensInterchange(page, locale) {
  await phase(page, 1).click();
  await importAnswer(page, lensFixture());
  const runOther = page.locator("#btnRunOtherLens");
  await expect(runOther).toBeVisible();
  await audit(page, "run other lens");
  await runOther.click();
  await expect(phase(page, 1)).toHaveAttribute("aria-current", "step");
  await expect(page.locator("#inpTopic")).toHaveValue(TOPIC);
  await expect(page.locator("#inpContext")).toHaveValue(CONTEXT);
  await expect(page.locator('input[name="lensChoice"][value="biopolitical"]')).toBeChecked();
  await expect(page.locator("#lensHandoffNote")).toBeVisible();
  await audit(page, "lens handoff");

  await importAnswer(page, lensFixture("biopolitical"));
  const group = page.getByRole("radiogroup", { name: locale.group, exact: true });
  const strategic = radio(page, "strategic");
  const bio = radio(page, "biopolitical");
  await expect(group.getByRole("radio")).toHaveCount(2);
  await expect(bio).toHaveAttribute("aria-checked", "true");
  const fold = page.locator(".j-partner-fold");
  const summary = fold.getByText(locale.fold, { exact: true });
  await expect(fold.locator(".j-partner-body")).toBeHidden();
  await summary.click();
  await expect(fold.getByText(STRATEGIC_FINDING)).toBeVisible();
  await audit(page, "paired lens controls and open fold");

  await bio.focus();
  await bio.press(locale.dir === "rtl" ? "ArrowRight" : "ArrowLeft");
  await expect(strategic).toHaveAttribute("aria-checked", "true");
  await expect(strategic).toBeFocused();
  await summary.click();
  await expect(fold.getByText(BIOPOLITICAL_FINDING)).toBeVisible();
  await fold.locator("#btnFoldSwitchPartner").click();
  await expect(bio).toHaveAttribute("aria-checked", "true");
  await expect(bio).toBeFocused();
}

for (const locale of locales) {
  for (const theme of ["light", "dark"]) {
    for (const viewport of viewports) {
      test(`0.2.0 surfaces in ${locale.lang}, ${theme}, ${viewport.width}px`, async ({ page, context, baseURL }) => {
        const appOrigin = new URL(baseURL).origin;
        const externalRequests = [];
        context.on("request", (request) => {
          const url = new URL(request.url());
          if (/^https?:$/.test(url.protocol) && url.origin !== appOrigin) externalRequests.push(url.href);
        });
        page.on("websocket", (socket) => {
          const url = new URL(socket.url());
          url.protocol = url.protocol === "wss:" ? "https:" : "http:";
          if (url.origin !== appOrigin) externalRequests.push(socket.url());
        });

        await page.setViewportSize(viewport);
        await page.addInitScript(({ lang, theme }) => {
          localStorage.setItem("jarbou3i-model-settings", JSON.stringify({ lang, analysisLang: lang, theme }));
        }, { lang: locale.lang, theme });
        await page.goto("./");
        await expect(page.locator("html")).toHaveAttribute("lang", locale.lang);
        await expect(page.locator("html")).toHaveAttribute("dir", locale.dir);
        await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
        await test.step("saved cases library", () => checkSavedCases(page));
        await test.step("lens interchange", () => checkLensInterchange(page, locale));
        expect(externalRequests).toEqual([]);
      });
    }
  }
}

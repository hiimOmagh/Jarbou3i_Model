import { test, expect } from "@playwright/test";
import fs from "node:fs/promises";
import path from "node:path";
import { PRODUCT_VERSION as EXPECTED_VERSION } from "./helpers/product-version.mjs";

const EVIDENCE_DIR = process.env.VISUAL_AUDIT_EVIDENCE_DIR || "visual-audit-evidence-local";
const LOCALES = [
  { id: "ar", dir: "rtl" },
  { id: "en", dir: "ltr" },
  { id: "fr", dir: "ltr" },
];
const THEMES = ["light", "dark"];
const VIEWPORTS = [
  { id: "desktop", width: 1440, height: 1000 },
  { id: "tablet", width: 834, height: 1112 },
  { id: "phone", width: 390, height: 844 },
];
const REPORT_VIEWPORTS = VIEWPORTS.filter(({ id }) => id !== "tablet");
const SCREENSHOT_KINDS = ["shell", "strategic-results", "biopolitical-results", "connections", "evidence-repair", "export-phase"];

function evidencePath(fileName) {
  return path.join(process.cwd(), EVIDENCE_DIR, fileName);
}

async function ensureEvidenceDir() {
  await fs.mkdir(evidencePath(""), { recursive: true });
}

async function saveScreenshot(page, testInfo, fileName) {
  await ensureEvidenceDir();
  const filePath = evidencePath(fileName);
  await page.screenshot({ path: filePath, fullPage: false, animations: "disabled", caret: "hide" });
  await testInfo.attach(fileName, { path: filePath, contentType: "image/png" });
}

async function waitForVisualAssets(page) {
  const mascot = page.locator(".j-guide-rail img");
  await expect.poll(() => mascot.evaluate((image) => image.complete && image.naturalWidth > 0)).toBe(true);
  await mascot.evaluate((image) => image.decode?.());
}

async function anchorViewport(page, selector, offset = 16) {
  await page.locator(selector).first().evaluate((element, topOffset) => {
    const top = element.getBoundingClientRect().top + window.scrollY - topOffset;
    window.scrollTo({ top: Math.max(0, top), left: 0, behavior: "instant" });
  }, offset);
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
}

async function writeJson(testInfo, fileName, value) {
  await ensureEvidenceDir();
  const filePath = evidencePath(fileName);
  await fs.writeFile(filePath, `${JSON.stringify(value, null, 2)}\n`, "utf8");
  await testInfo.attach(fileName, { path: filePath, contentType: "application/json" });
}

async function openExportedReport(page, testInfo, { locale, viewport, lens, key }) {
  await page.setViewportSize({ width: viewport.width, height: viewport.height });
  await page.goto("./");
  await page.locator(`#lang${locale.id[0].toUpperCase()}${locale.id.slice(1)}`).click();
  await page.locator(`input[name="lensChoice"][value="${lens}"]`).check();
  await page.locator("#btnSeeExample").click();
  await page.locator("#btnGoP3").click();

  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.locator("#btnDlDraft").click(),
  ]);
  const downloadPath = testInfo.outputPath(`report-${lens}-${key}.html`);
  await download.saveAs(downloadPath);
  const html = await fs.readFile(downloadPath, "utf8");
  await page.setContent(html, { waitUntil: "load" });
  await expect(page.locator("html")).toHaveAttribute("lang", locale.id);
  await expect(page.locator(`[data-analysis-lens="${lens}"]`)).toBeVisible();
  const reportOverflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(reportOverflow).toBeLessThanOrEqual(2);
}

const cases = LOCALES.flatMap((locale) => THEMES.flatMap((theme) =>
  VIEWPORTS.map((viewport) => ({ locale, theme, viewport })),
));
const reportCases = LOCALES.flatMap((locale) => REPORT_VIEWPORTS.map((viewport) => ({ locale, viewport })));

test.describe("Release Candidate visual audit evidence", () => {
  for (const auditCase of cases) {
    const { locale, theme, viewport } = auditCase;
    const key = `${locale.id}-${theme}-${viewport.id}`;
    test(key, async ({ page }, testInfo) => {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      await page.addInitScript(
        ({ lang, savedTheme }) => localStorage.setItem(
          "jarbou3i-model-settings",
          JSON.stringify({ lang, analysisLang: lang, theme: savedTheme }),
        ),
        { lang: locale.id, savedTheme: theme },
      );
      await page.goto("./");
      await expect(page.locator("html")).toHaveAttribute("lang", locale.id);
      await expect(page.locator("html")).toHaveAttribute("dir", locale.dir);
      await waitForVisualAssets(page);
      await page.evaluate(() => window.scrollTo(0, 0));
      await saveScreenshot(page, testInfo, `shell-${key}.png`);

      // Strategic 6-station results
      await page.locator("input[name='lensChoice'][value='strategic']").check();
      await page.locator("#btnSeeExample").click();
      await expect(page.locator(".j-map-line[data-vertical='false'] .j-map-station")).toHaveCount(6);
      await anchorViewport(page, ".j-map-wrap", 12);
      await saveScreenshot(page, testInfo, `strategic-results-${key}.png`);

      // Biopolitics 9-station vertical spine results
      await page.locator("#btnAskOwn").click();
      await page.locator("input[name='lensChoice'][value='biopolitical']").check();
      await page.locator("#btnSeeExample").click();
      await expect(page.locator(".j-map-line[data-vertical='true'] .j-map-station")).toHaveCount(9);
      await anchorViewport(page, ".j-map-wrap", 12);
      await saveScreenshot(page, testInfo, `biopolitical-results-${key}.png`);

      // Connections SVG graph & mobile rail
      await page.locator('[data-tab="connections"]').click();
      await expect(page.locator(".j-graph-wrap")).toBeVisible();
      await anchorViewport(page, ".j-graph-wrap", 12);
      await saveScreenshot(page, testInfo, `connections-${key}.png`);

      const mapGeometry = await page.locator(".j-graph-svg").evaluateAll((svgs) => svgs.map((svg) => {
        const rect = svg.getBoundingClientRect();
        const childrenOutside = [...svg.querySelectorAll(".j-graph-node")].filter((node) => {
          const r = node.getBoundingClientRect();
          return r.left < rect.left - 1 || r.right > rect.right + 1;
        }).length;
        return { scrollWidth: svg.clientWidth, clientWidth: svg.clientWidth, childrenOutside };
      }));
      expect(mapGeometry.length).toBe(1);
      expect(mapGeometry[0].childrenOutside).toBe(0);

      // Evidence & 1-pass Repair tab
      await page.locator('[data-tab="evidence"]').click();
      await expect(page.locator(".j-ev-list")).toBeVisible();
      await anchorViewport(page, ".j-ev-list", 12);
      await saveScreenshot(page, testInfo, `evidence-repair-${key}.png`);

      // Phase 3 Export & Sign-off
      await page.locator("#btnGoP3").click();
      await expect(page.locator(".j-export-grid")).toBeVisible();
      await anchorViewport(page, ".j-export-grid", 12);
      await saveScreenshot(page, testInfo, `export-phase-${key}.png`);

      const measurement = await page.evaluate(({ map }) => ({
        app_version: document.querySelector('meta[name="app-version"]')?.content,
        html_lang: document.documentElement.lang,
        html_dir: document.documentElement.dir,
        viewport: { width: innerWidth, height: innerHeight },
        page_scroll_width: document.documentElement.scrollWidth,
        page_client_width: document.documentElement.clientWidth,
        body_text_length: document.body.innerText.length,
        visible_buttons: [...document.querySelectorAll("button")].filter((button) => button.getClientRects().length).length,
        map_geometry: map,
      }), { map: mapGeometry });

      expect(measurement.page_scroll_width).toBeLessThanOrEqual(measurement.page_client_width + 1);
      expect(measurement.body_text_length).toBeGreaterThan(250);
      await writeJson(testInfo, `measurement-${key}.json`, measurement);
    });
  }

  for (const reportCase of reportCases) {
    const { locale, viewport } = reportCase;
    const key = `${locale.id}-${viewport.id}`;
    test(`standalone-report-${key}`, async ({ page }, testInfo) => {
      await openExportedReport(page, testInfo, { locale, viewport, lens: "biopolitical", key });
      await saveScreenshot(page, testInfo, `report-${key}.png`);
      await page.emulateMedia({ colorScheme: "dark" });
      await saveScreenshot(page, testInfo, `report-dark-${key}.png`);
    });

    test(`strategic-report-${key}`, async ({ page }, testInfo) => {
      await openExportedReport(page, testInfo, { locale, viewport, lens: "strategic", key });
      await saveScreenshot(page, testInfo, `strategic-report-${key}.png`);
      await page.emulateMedia({ colorScheme: "dark" });
      await saveScreenshot(page, testInfo, `strategic-report-dark-${key}.png`);
    });
  }

  test.afterAll(async () => {
    const requiredFiles = cases.flatMap(({ locale, theme, viewport }) => {
      const key = `${locale.id}-${theme}-${viewport.id}`;
      return [...SCREENSHOT_KINDS.map((kind) => `${kind}-${key}.png`), `measurement-${key}.json`];
    });
    const reportFiles = reportCases.flatMap(({ locale, viewport }) => {
      const key = `${locale.id}-${viewport.id}`;
      return [
        `report-${key}.png`,
        `report-dark-${key}.png`,
        `strategic-report-${key}.png`,
        `strategic-report-dark-${key}.png`,
      ];
    });
    await ensureEvidenceDir();
    await fs.writeFile(evidencePath("visual-audit-metadata.json"), `${JSON.stringify({
      app_version: EXPECTED_VERSION,
      evidence_version: EXPECTED_VERSION,
      source_commit: process.env.GITHUB_SHA || process.env.SOURCE_COMMIT || "local-uncommitted",
      capture_set: "v11-language-theme-viewport-audit",
      visual_assets_decoded: true,
      deterministic_viewport_anchors: true,
      connections_target: "j-graph-wrap",
      generated_by: "tests/visual-audit-evidence.spec.js",
      projects: ["chromium"],
      locales: LOCALES,
      themes: THEMES,
      viewports: VIEWPORTS,
      case_count: cases.length,
      report_case_count: reportCases.length,
      screenshot_count: cases.length * SCREENSHOT_KINDS.length + reportCases.length * 4,
      coverage: [...SCREENSHOT_KINDS, "report", "report-dark", "strategic-report", "strategic-report-dark"],
      required_files: [...requiredFiles, ...reportFiles, "visual-audit-metadata.json"],
    }, null, 2)}\n`, "utf8");
  });
});

import { test, expect } from "@playwright/test";
import fs from "node:fs/promises";
import path from "node:path";

async function fixture(name) {
  return JSON.parse(await fs.readFile(path.join(process.cwd(), "fixtures", name), "utf8"));
}

test.describe("Runtime import validation", () => {
  test("imports canonical Strategic 1.1.0 and Biopolitics 2.1.0 fixtures and starts AI sources unverified", async ({ page }) => {
    await page.goto("./");
    await page.locator("#langEn").click();

    const strat = await fixture("sample-analysis-en.json");
    await page.locator("#inpAnswer").fill(JSON.stringify(strat));
    await page.locator("#btnRunImport").click();
    await expect(page.locator("#phaseNav [data-phase='2']")).toHaveAttribute("aria-current", "step");
    await expect(page.locator(".j-map-line[data-vertical='false'] .j-map-station")).toHaveCount(6);
    await expect(page.locator(".j-status[data-tone='warn']")).toBeVisible();

    await page.locator("#phaseNav [data-phase='1']").click();
    const bio = await fixture("sample-analysis-bio-en.json");
    await page.locator("#inpAnswer").fill(JSON.stringify(bio));
    await page.locator("#btnRunImport").click();
    await expect(page.locator(".j-map-line[data-vertical='true'] .j-map-station")).toHaveCount(9);
  });

  test("detects truncated JSON and offers the short Continue prompt button", async ({ page }) => {
    await page.goto("./");
    await page.locator("#langEn").click();
    await page.locator("#inpAnswer").fill('```json\n{"analysis_lens":"strategic","subject":{"title":"Half');
    await page.locator("#btnRunImport").click();
    await expect(page.locator("#btnCopyContinue")).toBeVisible();
  });

  test("shows safe error banner with Load finished example CTA on unparseable prose", async ({ page }) => {
    await page.goto("./");
    await page.locator("#langEn").click();
    await page.locator("#inpAnswer").fill("Not JSON at all.");
    await page.locator("#btnRunImport").click();
    await expect(page.locator("#btnBannerSample")).toBeVisible();
    await page.locator("#btnBannerSample").click();
    await expect(page.locator("#phaseNav [data-phase='2']")).toHaveAttribute("aria-current", "step");
  });

  test("strips javascript: source URLs and leaves unsafe URL unverified", async ({ page }) => {
    await page.goto("./");
    await page.locator("#langEn").click();
    const data = await fixture("sample-analysis-en.json");
    data.evidence.items[0].source_url = "javascript:alert(1)";
    await page.locator("#inpAnswer").fill(JSON.stringify(data));
    await page.locator("#btnRunImport").click();
    await page.locator('[data-tab="evidence"]').click();
    await expect(page.locator('[data-ev-verify]').first()).toBeVisible();
    const links = await page.locator(".j-ev-card a[href^='javascript:']").count();
    expect(links).toBe(0);
  });
});

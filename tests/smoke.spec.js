import { test, expect } from "@playwright/test";
import { PRODUCT_VERSION } from "./helpers/product-version.mjs";

test("runs under the production content security policy without violations", async ({ page }) => {
  await page.addInitScript(() => {
    window.__cspViolations = [];
    document.addEventListener("securitypolicyviolation", (event) => {
      window.__cspViolations.push(`${event.violatedDirective} ${event.blockedURI}`);
    });
  });
  const response = await page.goto("./");
  expect(response?.headers()["content-security-policy"]).toContain("script-src 'self'");
  await page.locator("#btnSeeExample").click();
  await expect(page.locator("#phaseNav [data-phase='2']")).toHaveAttribute("aria-current", "step");
  expect(await page.evaluate(() => window.__cspViolations)).toEqual([]);
});

test("Jarbou3i Model core flow", async ({ page }) => {
  await page.goto("./");
  await expect(page.locator("#btnSeeExample")).toBeVisible();
  await expect(page.locator("meta[name='app-version']")).toHaveAttribute("content", PRODUCT_VERSION);

  const platform = await page.evaluate(() => window.Jarbou3iPlatformDiagnostics?.inspect());
  expect(platform?.runtimeVersion).toBe("1.0.0");
  expect(platform?.appVersion).toBe(PRODUCT_VERSION);
  expect(platform?.lenses.map((lens) => lens.id)).toEqual(["strategic", "biopolitical"]);
  expect(platform?.performance.measures.map((measure) => measure.name)).toEqual(
    expect.arrayContaining(["boot.initialize", "render.shell", "render.phase"]),
  );
  expect(platform?.performance.entryCount).toBeLessThanOrEqual(160);

  await expect(page.locator(".j-brand img")).toHaveAttribute("src", /jarbou3i-mascot-192\.png$/);
  await expect(page.locator(".j-guide-rail img")).toHaveAttribute("src", /jarbou3i-mascot-192\.png$/);
  await expect(page.locator("link[rel='manifest']")).toHaveAttribute("href", "manifest.webmanifest");

  await page.locator("#langFr").click();
  await expect(page.locator("html")).toHaveAttribute("lang", "fr");
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
  await expect(page.locator("#btnCopyPrompt")).toContainText("Copier le prompt");

  await page.locator("#langAr").click();
  await expect(page.locator("html")).toHaveAttribute("lang", "ar");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");

  await page.locator("#langEn").click();
  await page.locator("#btnMenu").click();
  await expect(page.locator("#displayMenu")).toBeVisible();
  await page.locator("#btnThemeDark").click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.locator("#btnThemeDark")).toHaveAttribute("aria-checked", "true");
  await page.keyboard.press("Escape");
  await expect(page.locator("#displayMenu")).toBeHidden();

  await page.locator("input[name='lensChoice'][value='biopolitical']").check();
  await page.locator("#inpTopic").fill("Digital health passports, 2020-2022");
  await expect(page.locator("#promptOut")).toContainText("LENS: Biopolitics");
  await expect(page.locator("#promptOut")).toContainText("Digital health passports, 2020-2022");

  await page.locator("#btnSeeExample").click();
  await expect(page.locator("#phaseNav [data-phase='2']")).toHaveAttribute("aria-current", "step");
  await expect(page.locator(".j-map-line[data-vertical='true'] .j-map-station")).toHaveCount(9);

  for (const tab of ["case", "connections", "evidence"]) {
    const tabBtn = page.locator(`[data-tab="${tab}"]`);
    await tabBtn.focus();
    await expect(tabBtn).toBeFocused();
    await tabBtn.click();
    await expect(tabBtn).toHaveAttribute("aria-selected", "true");
  }

  await page.locator("#btnGoP3").click();
  await expect(page.locator("#phaseNav [data-phase='3']")).toHaveAttribute("aria-current", "step");
  await expect(page.locator("#btnDlDraft")).toBeVisible();
  await expect(page.locator("#btnDlJson")).toBeVisible();
});

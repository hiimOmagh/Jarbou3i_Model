import { test, expect } from "@playwright/test";

async function expectDialogFocusContained(page, id) {
  const dialog = page.locator(`#${id}[open]`);
  await expect(dialog).toBeVisible();
  await expect.poll(() => dialog.evaluate((el) => el.contains(document.activeElement))).toBe(true);
  await page.keyboard.press("Tab");
  await expect.poll(() => dialog.evaluate((el) => el.contains(document.activeElement))).toBe(true);
  await page.keyboard.press("Shift+Tab");
  await expect.poll(() => dialog.evaluate((el) => el.contains(document.activeElement))).toBe(true);
}

test.beforeEach(async ({ page }) => {
  await page.goto("./");
  await page.locator("#langEn").click();
  await page.locator("#btnSeeExample").click();
});

test("Inspector dialog keeps focus contained", async ({ page }) => {
  await page.locator("[data-open-rec]").first().click();
  await expectDialogFocusContained(page, "inspectorDialog");
});

test("Repair dialog keeps focus contained", async ({ page }) => {
  await page.locator("#btnOpenRepair").click();
  await expectDialogFocusContained(page, "repairDialog");
});

test("Council dialog keeps focus contained", async ({ page }) => {
  await page.locator("#btnMenu").click();
  await page.locator("#btnMenuCouncil").click();
  await expectDialogFocusContained(page, "councilDialog");
});

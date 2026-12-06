import { test, expect } from "@playwright/test";

for (const language of ["Ar", "En", "Fr"]) {
  test(`skip navigation is inert during a dialog in ${language}`, async ({ page }) => {
    await page.goto("./");
    await page.locator(`#lang${language}`).click();
    await page.locator("#btnMenu").click();
    await page.locator("#btnMenuCouncil").click();
    await expect(page.locator("#councilDialog")).toHaveAttribute("open", "");
    await expect(page.locator("#appShell")).toHaveAttribute("inert", "");

    const skip = page.locator(".j-skip");
    await skip.focus();
    await expect(skip).not.toBeFocused();

    await page.keyboard.press("Escape");
    await expect(page.locator("#appShell")).not.toHaveAttribute("inert", "");
    await skip.focus();
    await expect(skip).toBeFocused();
  });

  for (const explore of [false, true]) {
    test(`skip navigation enters ${explore ? "explore" : "ask"} workspace in ${language}`, async ({ page }) => {
      await page.goto("./");
      await page.locator(`#lang${language}`).click();
      if (explore) await page.locator("#btnSeeExample").click();
      const main = page.locator("#mainContent");
      await expect(main).toBeVisible();
      const skip = page.locator(".j-skip");
      await expect(skip).toHaveAttribute("href", "#mainContent");
      await skip.focus();
      await page.keyboard.press("Enter");
      await expect(main).toBeFocused();
      await expect(main).toHaveAttribute("tabindex", "-1");
    });
  }
}

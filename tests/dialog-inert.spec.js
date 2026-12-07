import { test, expect } from "@playwright/test";

test("native dialogs make appShell inert, keep toast outside inert, and restore opener on Escape", async ({ page }) => {
  await page.goto("./");
  await page.locator("#langEn").click();
  await page.locator("#btnSeeExample").click();

  const opener = page.locator("[data-open-rec]").first();
  await opener.focus();
  await opener.click();

  await expect(page.locator("#inspectorDialog")).toHaveAttribute("open", "");
  await expect(page.locator("#appShell")).toHaveAttribute("inert", "");
  await expect(page.locator("#toast")).not.toHaveAttribute("inert", "");

  await page.locator("#btnCloseInsp").evaluate((el) => el.focus());
  await expect.poll(() => page.locator("#inspectorDialog").evaluate((el) => el.contains(document.activeElement))).toBe(true);

  await page.keyboard.press("Escape");
  await expect(page.locator("#inspectorDialog")).not.toHaveAttribute("open", "");
  await expect(page.locator("#appShell")).not.toHaveAttribute("inert", "");
  await expect(opener).toBeFocused();
});

test("council dialog makes shell inert and returns focus to menu button", async ({ page }) => {
  await page.goto("./");
  await page.locator("#btnMenu").click();
  await page.locator("#btnMenuCouncil").click();

  await expect(page.locator("#councilDialog")).toHaveAttribute("open", "");
  await expect(page.locator("#appShell")).toHaveAttribute("inert", "");
  await page.keyboard.press("Escape");
  await expect(page.locator("#councilDialog")).not.toHaveAttribute("open", "");
  await expect(page.locator("#appShell")).not.toHaveAttribute("inert", "");
  await expect(page.locator("#btnMenu")).toBeFocused();
});

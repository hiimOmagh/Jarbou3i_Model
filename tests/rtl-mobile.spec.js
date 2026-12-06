import { test, expect } from "@playwright/test";

test.describe("RTL and mobile layout smoke", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("Arabic mobile flow remains readable and does not overflow horizontally", async ({ page }) => {
    await page.goto("./");
    await page.locator("#langAr").click();
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.locator(".j-guide-rail")).toBeVisible();
    await page.locator("#btnSeeExample").click();
    await expect(page.locator("#phaseNav [data-phase='2']")).toHaveAttribute("aria-current", "step");

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(2);

    await page.locator('[data-tab="evidence"]').click();
    await expect(page.locator(".j-ev-list")).toBeVisible();

    await page.locator('[data-tab="connections"]').click();
    await expect(page.locator(".j-conn-mobile-rail")).toBeVisible();
  });

  test("Arabic keeps a pasted JSON answer left to right", async ({ page }) => {
    await page.goto("./");
    await page.locator("#langAr").click();
    const answer = page.locator("#inpAnswer");
    const direction = () => answer.evaluate((el) => el.dir || getComputedStyle(el).direction);
    expect(await direction()).toBe("rtl");
    await answer.fill('{ "interests": [], "actors": [] }');
    expect(await direction()).toBe("ltr");
  });
});

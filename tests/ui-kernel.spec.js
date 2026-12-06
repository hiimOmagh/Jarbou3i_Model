import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const harness = (query) => `./tests/ui-harness/index.html?${query}`;

async function open(page, query) {
  await page.goto(harness(query));
  await expect(page.locator("html")).toHaveAttribute("data-ready", "true");
}

test.describe("Design-system kernel", () => {
  for (const lang of ["en", "ar", "fr"]) {
    for (const theme of ["dark", "light"]) {
      test(`${lang} ${theme}: contracts, contrast and reflow hold`, async ({ page }, testInfo) => {
        await open(page, `lang=${lang}&theme=${theme}`);
        await expect(page.locator("html")).toHaveAttribute("dir", lang === "ar" ? "rtl" : "ltr");
        expect(await page.evaluate(() => window.kernelHarness.problems())).toEqual([]);
        const { violations } = await new AxeBuilder({ page }).analyze();
        const serious = violations.filter((violation) => ["serious", "critical"].includes(violation.impact));
        expect(serious, JSON.stringify(serious, null, 2)).toEqual([]);
        await page.setViewportSize({ width: 375, height: 812 });
        expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
        await testInfo.attach(`kernel-${lang}-${theme}-375`, { body: await page.screenshot({ fullPage: true }), contentType: "image/png" });
      });
    }
  }

  test("compact density tightens cards and keeps 44px controls", async ({ page }) => {
    await open(page, "lang=en&theme=dark&density=compact");
    const card = await page.locator(".j-card").first().evaluate((el) => getComputedStyle(el).paddingTop);
    expect(card).toBe("16px");
    const button = await page.locator(".j-btn").first().evaluate((el) => el.getBoundingClientRect().height);
    expect(button).toBeGreaterThanOrEqual(44);
  });

  test("a segmented control moves with the arrows, mirrored in Arabic", async ({ page }) => {
    await open(page, "lang=en&theme=dark");
    await page.locator('[data-param="language"] [aria-checked="true"]').focus();
    await page.keyboard.press("ArrowRight");
    await expect(page.locator("html")).toHaveAttribute("lang", "fr");

    await open(page, "lang=ar&theme=dark");
    await page.locator('[data-param="language"] [aria-checked="true"]').focus();
    await page.keyboard.press("ArrowLeft");
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
  });

  test("reduced motion stops transitions", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await open(page, "lang=en&theme=dark");
    const duration = await page.locator(".j-btn").first().evaluate((el) => getComputedStyle(el).transitionDuration);
    expect(duration.split(",").every((value) => parseFloat(value) <= 0.001)).toBe(true);
  });

  test("live app satisfies kernel DOM contracts across both themes", async ({ page }) => {
    await page.goto("./");
    await page.locator("#langEn").click();
    const read = () =>
      page.evaluate(async () => {
        const { checkContracts } = await import("./src/ui/contracts.js");
        const root = getComputedStyle(document.documentElement);
        return {
          theme: document.documentElement.dataset.theme,
          bg: root.getPropertyValue("--j-bg").trim(),
          fg: root.getPropertyValue("--j-fg").trim(),
          problems: checkContracts(document).filter((p) => !p.problem.includes("not a kernel")),
        };
      });
    const light = await read();
    expect(light.theme).toBe("light");
    expect(light.problems).toEqual([]);

    await page.locator("#btnMenu").click();
    await page.locator("#btnThemeDark").click();
    const dark = await read();
    expect(dark.theme).toBe("dark");
    expect(dark.bg).not.toBe(light.bg);
    expect(dark.problems).toEqual([]);
  });
});

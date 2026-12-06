import { test, expect } from "@playwright/test";

const LOCALES = [
  { id: "ar", dir: "rtl" },
  { id: "en", dir: "ltr" },
  { id: "fr", dir: "ltr" },
];
const THEMES = ["light", "dark"];
const REFLOW_WIDTHS = [
  { width: 640, height: 900, equivalentZoom: 200 },
  { width: 320, height: 800, equivalentZoom: 400 },
];

async function expectNoPageOverflow(page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
  );
  expect(overflow).toBe(false);
}

test.describe("Release Candidate 200% and 400% equivalent reflow audit", () => {
  for (const locale of LOCALES) {
    for (const theme of THEMES) {
      for (const viewport of REFLOW_WIDTHS) {
        test(`${locale.id} ${theme} at ${viewport.equivalentZoom}% equivalent reflows without loss`, async ({ page }) => {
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
          await expectNoPageOverflow(page);

          await page.locator("#btnSeeExample").click();
          await expect(page.locator("#phaseNav [data-phase='2']")).toHaveAttribute("aria-current", "step");
          await expectNoPageOverflow(page);

          await page.locator('[data-tab="connections"]').click();
          await expectNoPageOverflow(page);

          await page.locator('[data-tab="evidence"]').click();
          await expectNoPageOverflow(page);

          await page.locator("#btnGoP3").click();
          await expect(page.locator("#phaseNav [data-phase='3']")).toHaveAttribute("aria-current", "step");
          await expectNoPageOverflow(page);
        });
      }
    }
  }
});

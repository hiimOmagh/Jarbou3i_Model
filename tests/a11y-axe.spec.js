import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const TAGS = ["wcag2a", "wcag2aa", "wcag22aa"];

async function settle(page) {
  await page.evaluate(() => {
    for (const animation of document.getAnimations()) {
      if (animation.effect?.getComputedTiming().iterations !== Infinity) animation.finish();
    }
  });
}

for (const [lang, button] of [["en", "#langEn"], ["ar", "#langAr"], ["fr", "#langFr"]]) {
  test(`axe finds no WCAG A/AA/2.2 violations on Phase 1 & Phase 2 in ${lang}`, async ({ page }) => {
    await page.goto("./");
    // Keep timed toast dismissal from starting a fade during either axe scan.
    // Finishing existing animations alone cannot stop transitions started later.
    await page.addStyleTag({ content: '*, *::before, *::after { animation: none !important; transition: none !important; }' });
    await page.locator(button).click();
    await settle(page);

    const brief = (v) => v.map((x) => ({ rule: x.id, impact: x.impact, targets: x.nodes.map((n) => n.target.join(" ")) }));

    const phase1 = await new AxeBuilder({ page }).withTags(TAGS).analyze();
    expect(brief(phase1.violations), `phase 1 ${lang}`).toEqual([]);

    await page.locator("#btnSeeExample").click();
    await expect(page.locator("#phaseNav [data-phase='2']")).toHaveAttribute("aria-current", "step");
    await settle(page);

    const phase2 = await new AxeBuilder({ page }).withTags(TAGS).analyze();
    expect(brief(phase2.violations), `phase 2 ${lang}`).toEqual([]);
  });
}

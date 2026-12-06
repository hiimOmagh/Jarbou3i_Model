import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

async function expectNoSeriousViolations(page) {
  await page.evaluate(() => {
    for (const animation of document.getAnimations()) {
      if (animation.effect?.getComputedTiming().iterations !== Infinity) animation.finish();
    }
  });
  const results = await new AxeBuilder({ page }).analyze();
  const serious = results.violations.filter((violation) =>
    ["serious", "critical"].includes(violation.impact),
  );
  expect(serious, JSON.stringify(serious, null, 2)).toEqual([]);
}

test("runtime accessibility and keyboard contract across v0.1.0 phases", async ({ page }) => {
  await page.goto("./");
  await expect(page.locator("html")).toHaveAttribute("lang", /^(ar|en|fr)$/);
  await expect(page.locator("#toast")).toHaveAttribute("role", "status");
  await expectNoSeriousViolations(page);

  // Radiogroup keyboard navigation wraps cleanly in RTL.
  await page.locator("#langAr").focus();
  await page.keyboard.press("ArrowLeft");
  await expect(page.locator("#langEn")).toBeFocused();
  await expect(page.locator("#langEn")).toHaveAttribute("aria-checked", "true");

  // Load finished example -> Phase 2 -> Inspector native <dialog> + focus restoration.
  await page.locator("#btnSeeExample").click();
  await expect(page.locator("#phaseNav [data-phase='2']")).toHaveAttribute("aria-current", "step");
  await expectNoSeriousViolations(page);

  const recOpen = page.locator("[data-open-rec]").first();
  await recOpen.focus();
  await recOpen.click();
  await expect(page.locator("#inspectorDialog")).toHaveAttribute("open", "");
  await expect(page.locator("#appShell")).toHaveAttribute("inert", "");
  await expectNoSeriousViolations(page);
  await page.keyboard.press("Escape");
  await expect(page.locator("#inspectorDialog")).not.toHaveAttribute("open", "");
  await expect(recOpen).toBeFocused();

  // Menu -> Council native <dialog> -> Escape restores menu trigger.
  await page.locator("#btnMenu").click();
  await page.locator("#btnMenuCouncil").click();
  await expect(page.locator("#councilDialog")).toHaveAttribute("open", "");
  await expectNoSeriousViolations(page);
  await page.keyboard.press("Escape");
  await expect(page.locator("#btnMenu")).toBeFocused();
});

function auditFilledText(selector) {
  const channels = (value) => value.match(/[\d.]+/g).slice(0, 4).map(Number);
  const luminance = ([r, g, b]) => {
    const linear = (c) => ((c /= 255) <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
    return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
  };
  const contrast = (a, b) => {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
  };
  return [...document.querySelectorAll(selector)].flatMap((element) => {
    const style = getComputedStyle(element);
    if (!element.getClientRects().length || !(element.innerText || "").trim()) return [];
    if (!style.color.startsWith("rgb") || !style.backgroundColor.startsWith("rgb")) return [];
    const fill = channels(style.backgroundColor);
    if (fill.length === 4 && fill[3] < 1) return [];
    const ratio = contrast(channels(style.color), fill);
    return [{ id: element.id || element.className, ratio: Number(ratio.toFixed(2)) }];
  });
}

for (const theme of ["light", "dark"]) {
  test(`toast keeps readable text in ${theme} theme`, async ({ page }) => {
    await page.goto("./");
    await page.locator("#langEn").click();
    if (theme === "dark") {
      await page.locator("#btnMenu").click();
      await page.locator("#btnThemeDark").click();
      await page.keyboard.press("Escape");
    }
    await page.locator('[data-starter-id="semi"]').click();
    await page.locator("#btnCopyPrompt").click();
    await expect(page.locator("#toast")).toHaveAttribute("data-open", "true");
    const audited = await page.evaluate(auditFilledText, '#toast[data-open="true"]');
    expect(audited.map((entry) => entry.id)).toEqual(["toast"]);
    expect(audited.filter((entry) => entry.ratio < 4.5)).toEqual([]);
  });
}

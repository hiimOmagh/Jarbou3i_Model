import { test, expect } from "@playwright/test";
import fs from "node:fs/promises";
import path from "node:path";

async function fixture(name) {
  return JSON.parse(await fs.readFile(path.join(process.cwd(), "fixtures", name), "utf8"));
}

test.describe("AI interchange tolerant recovery & canonical contract preservation", () => {
  test("recovers fenced, commented, trailing-comma JSON in the live workbench", async ({ page }) => {
    await page.goto("./");
    await page.locator("#langEn").click();
    const raw = await fixture("sample-analysis-en.json");
    const wrapped = `Sure! Here is your analysis:\n\`\`\`json\n// preamble\n${JSON.stringify(raw, null, 2).replace(/\}\s*$/, ",\n}\n")}\n\`\`\`\nLet me know if you want changes.`;
    await page.locator("#inpAnswer").fill(wrapped);
    await page.locator("#btnRunImport").click();
    await expect(page.locator("#phaseNav [data-phase='2']")).toHaveAttribute("aria-current", "step");
    await expect(page.locator(".j-map-line .j-map-station")).toHaveCount(6);
  });

  test("recovers Biopolitics canonical 2.1.0 payload across 9 stations without data loss", async ({ page }) => {
    await page.goto("./");
    await page.locator("#langEn").click();
    const raw = await fixture("sample-analysis-bio-en.json");
    await page.locator("#inpAnswer").fill(JSON.stringify(raw));
    await page.locator("#btnRunImport").click();
    await expect(page.locator("#phaseNav [data-phase='2']")).toHaveAttribute("aria-current", "step");
    await expect(page.locator(".j-map-line[data-vertical='true'] .j-map-station")).toHaveCount(9);
  });
});

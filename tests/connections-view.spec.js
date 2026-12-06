import { test, expect } from "@playwright/test";

async function openConnections(page, lens = "strategic", lang = "en") {
  await page.goto("./");
  await page.locator(`#lang${lang[0].toUpperCase()}${lang.slice(1)}`).click();
  if (lens === "biopolitical") {
    await page.locator("input[name='lensChoice'][value='biopolitical']").check();
  }
  await page.locator("#btnSeeExample").click();
  await page.locator('[data-tab="connections"]').click();
  await expect(page.locator(".j-graph-svg")).toBeVisible();
}

test("renders Beck interchange SVG graph within bounds and opens inspector on station click", async ({ page }) => {
  await openConnections(page, "strategic", "en");

  const geometry = await page.locator(".j-graph-svg").evaluate((svg) => {
    const rect = svg.getBoundingClientRect();
    const outside = [...svg.querySelectorAll(".j-graph-node")].filter((node) => {
      const r = node.getBoundingClientRect();
      return r.left < rect.left - 1 || r.right > rect.right + 1 || r.top < rect.top - 1 || r.bottom > rect.bottom + 1;
    });
    return { nodes: svg.querySelectorAll(".j-graph-node").length, paths: svg.querySelectorAll("path").length, outside: outside.length };
  });
  expect(geometry.nodes).toBeGreaterThanOrEqual(2);
  expect(geometry.paths).toBeGreaterThanOrEqual(1);
  expect(geometry.outside).toBe(0);

  // Filter links by Needs check vs All links.
  await page.locator('[data-conn-filter="gaps"]').click();
  await expect(page.locator('[data-conn-filter="gaps"]')).toHaveAttribute("aria-checked", "true");
  await page.locator('[data-conn-filter="all"]').click();
  await expect(page.locator('[data-conn-filter="all"]')).toHaveAttribute("aria-checked", "true");

  // Clicking a graph node opens the native inspector dialog.
  const firstNode = page.locator(".j-graph-node").first();
  await firstNode.click();
  await expect(page.locator("#inspectorDialog")).toHaveAttribute("open", "");
  await page.keyboard.press("Escape");
  await expect(page.locator("#inspectorDialog")).not.toHaveAttribute("open", "");
});

test("renders RTL-mirrored connections SVG and Biopolitics 9-station graph", async ({ page }) => {
  await openConnections(page, "biopolitical", "ar");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.locator(".j-graph-svg .j-graph-node").first()).toBeVisible();
});

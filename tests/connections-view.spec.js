import { test, expect } from "@playwright/test";

async function openConnections(page, lens = "strategic", lang = "en") {
  await page.goto("./");
  await page.locator(`#lang${lang[0].toUpperCase()}${lang.slice(1)}`).click();
  if (lens === "biopolitical") {
    await page.locator("input[name='lensChoice'][value='biopolitical']").check();
  }
  await page.locator("#btnSeeExample").click();
  await page.locator('[data-tab="connections"]').click();
}

test("renders the connections graph or mobile rail and opens its inspector", async ({ page }, testInfo) => {
  await openConnections(page, "strategic", "en");
  const mobile = testInfo.project.name === "mobile-chrome";
  const svg = page.locator(".j-graph-svg");
  const rail = page.locator(".j-conn-mobile-rail");
  const items = rail.getByRole("button");

  if (mobile) {
    await expect(svg).toBeHidden();
    await expect(items.first()).toBeVisible();
  } else {
    await expect(svg).toBeVisible();
    const geometry = await svg.evaluate((graph) => {
      const rect = graph.getBoundingClientRect();
      const outside = [...graph.querySelectorAll(".j-graph-node")].filter((node) => {
        const r = node.getBoundingClientRect();
        return r.left < rect.left - 1 || r.right > rect.right + 1 || r.top < rect.top - 1 || r.bottom > rect.bottom + 1;
      });
      return { nodes: graph.querySelectorAll(".j-graph-node").length, paths: graph.querySelectorAll("path").length, outside: outside.length };
    });
    expect(geometry.nodes).toBeGreaterThanOrEqual(2);
    expect(geometry.paths).toBeGreaterThanOrEqual(1);
    expect(geometry.outside).toBe(0);
  }

  // Filter links by Needs check vs All links.
  await page.locator('[data-conn-filter="gaps"]').click();
  await expect(page.locator('[data-conn-filter="gaps"]')).toHaveAttribute("aria-checked", "true");
  await page.locator('[data-conn-filter="all"]').click();
  await expect(page.locator('[data-conn-filter="all"]')).toHaveAttribute("aria-checked", "true");

  // Clicking a graph node opens the native inspector dialog.
  const firstNode = (mobile ? items : svg.locator(".j-graph-node")).first();
  await firstNode.click();
  await expect(page.locator("#inspectorDialog")).toHaveAttribute("open", "");
  await page.keyboard.press("Escape");
  await expect(page.locator("#inspectorDialog")).not.toHaveAttribute("open", "");
});

test("renders RTL connections for the nine-station Biopolitics model", async ({ page }, testInfo) => {
  await openConnections(page, "biopolitical", "ar");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  const connection = testInfo.project.name === "mobile-chrome"
    ? ".j-conn-mobile-rail button" : ".j-graph-svg .j-graph-node";
  await expect(page.locator(connection).first()).toBeVisible();
});

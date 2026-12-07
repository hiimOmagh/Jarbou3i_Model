import { test, expect } from "@playwright/test";

test("first visit opens in Arabic RTL with zero external requests", async ({ page }) => {
  const externalUrls = [];
  page.on("request", (req) => {
    const url = req.url();
    if (!url.startsWith("http://127.0.0.1") && !url.startsWith("http://localhost") && !url.startsWith("data:") && !url.startsWith("blob:")) {
      externalUrls.push(url);
    }
  });

  await page.goto("./");
  await expect(page.locator("html")).toHaveAttribute("lang", "ar");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  expect(externalUrls).toEqual([]);
});

test("language and theme selections persist across reloads", async ({ page }) => {
  await page.goto("./");
  await page.locator("#langFr").click();
  await expect(page.locator("html")).toHaveAttribute("lang", "fr");
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");

  await page.locator("#btnMenu").click();
  await page.locator("#btnThemeDark").click();
  await page.reload();

  await expect(page.locator("html")).toHaveAttribute("lang", "fr");
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
});

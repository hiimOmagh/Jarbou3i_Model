import { test, expect } from "@playwright/test";
import fs from "node:fs/promises";

test("the production error envelope excludes private data and disables IP inference", async ({ page }) => {
  const origin = "https://jarbou3i-model.pages.dev";
  const ingest = "https://o4512425454206976.ingest.de.sentry.io/api/4512458523869264/envelope/";
  const marker = "private-prompt-and-api-key";
  const bundle = await fs.readFile(new URL("../assets/vendor/browser-error-reporting.js", import.meta.url), "utf8");
  const headers = await fs.readFile(new URL("../_headers", import.meta.url), "utf8");
  const policy = headers.match(/^  Content-Security-Policy: (.+)$/m)[1].trim();
  await page.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.href.startsWith(ingest)) {
      return route.fulfill({ json: {}, headers: { "Access-Control-Allow-Origin": origin } });
    }
    if (url.origin !== origin) return route.abort();
    if (url.pathname === "/") {
      return route.fulfill({
        contentType: "text/html",
        headers: { "Content-Security-Policy": policy },
        body: `<script type="module" src="/boot.js"></script><script type="module" src="/src/app.js?${marker}"></script>`,
      });
    }
    const modules = {
      "/boot.js": 'import { startBrowserErrorReporting } from "/vendor.js"; startBrowserErrorReporting(["/src/app.js"]);',
      "/vendor.js": bundle,
      "/src/app.js": `throw new TypeError("${marker}");`,
    };
    if (!(url.pathname in modules)) return route.abort();
    return route.fulfill({ contentType: "text/javascript", body: modules[url.pathname] });
  });

  const request = page.waitForRequest((req) => req.url().startsWith(ingest) && req.method() === "POST");
  await page.goto(`${origin}/?${marker}#${marker}`);
  const wire = await request;
  const body = wire.postData();
  expect(wire.url()).not.toContain(marker);
  expect((await wire.allHeaders()).referer).toBeUndefined();
  expect(body).not.toContain(marker);
  const lines = body.split("\n");
  expect(lines).toHaveLength(3);
  expect(JSON.parse(lines[0]).trace).toBeUndefined();
  expect(JSON.parse(lines[1]).type).toBe("event");
  const event = JSON.parse(lines[2]);
  expect(event.sdk.settings.infer_ip).toBe("never");
  expect(event.exception.values[0].stacktrace.frames).toEqual([
    expect.objectContaining({ filename: `${origin}/src/app.js` }),
  ]);
});

test("runs under the production content security policy without violations", async ({ page }) => {
  await page.addInitScript(() => {
    window.__cspViolations = [];
    document.addEventListener("securitypolicyviolation", (event) => {
      window.__cspViolations.push(`${event.violatedDirective} ${event.blockedURI}`);
    });
  });
  const response = await page.goto("./");
  expect(response?.headers()["content-security-policy"]).toContain("script-src 'self'");
  await page.locator("#btnSeeExample").click();
  await expect(page.locator("#phaseNav [data-phase='2']")).toHaveAttribute("aria-current", "step");
  expect(await page.evaluate(() => window.__cspViolations)).toEqual([]);
});

test("Jarbou3i Model v0.1.0 core flow", async ({ page }) => {
  await page.goto("./");
  await expect(page.locator("#btnSeeExample")).toBeVisible();
  await expect(page.locator("meta[name='app-version']")).toHaveAttribute("content", "0.1.0");

  const platform = await page.evaluate(() => window.Jarbou3iPlatformDiagnostics?.inspect());
  expect(platform?.runtimeVersion).toBe("1.0.0");
  expect(platform?.appVersion).toBe("0.1.0");
  expect(platform?.lenses.map((lens) => lens.id)).toEqual(["strategic", "biopolitical"]);
  expect(platform?.performance.measures.map((measure) => measure.name)).toEqual(
    expect.arrayContaining(["boot.initialize", "render.shell", "render.phase"]),
  );
  expect(platform?.performance.entryCount).toBeLessThanOrEqual(160);

  await expect(page.locator(".j-brand img")).toHaveAttribute("src", /jarbou3i-mascot-192\.png$/);
  await expect(page.locator(".j-guide-rail img")).toHaveAttribute("src", /jarbou3i-mascot-192\.png$/);
  await expect(page.locator("link[rel='manifest']")).toHaveAttribute("href", "manifest.webmanifest");

  await page.locator("#langFr").click();
  await expect(page.locator("html")).toHaveAttribute("lang", "fr");
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
  await expect(page.locator("#btnCopyPrompt")).toContainText("Copier le prompt");

  await page.locator("#langAr").click();
  await expect(page.locator("html")).toHaveAttribute("lang", "ar");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");

  await page.locator("#langEn").click();
  await page.locator("#btnMenu").click();
  await expect(page.locator("#displayMenu")).toBeVisible();
  await page.locator("#btnThemeDark").click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.locator("#btnThemeDark")).toHaveAttribute("aria-checked", "true");
  await page.keyboard.press("Escape");
  await expect(page.locator("#displayMenu")).toBeHidden();

  await page.locator("input[name='lensChoice'][value='biopolitical']").check();
  await page.locator("#inpTopic").fill("Digital health passports, 2020-2022");
  await expect(page.locator("#promptOut")).toContainText("LENS: Biopolitics");
  await expect(page.locator("#promptOut")).toContainText("Digital health passports, 2020-2022");

  await page.locator("#btnSeeExample").click();
  await expect(page.locator("#phaseNav [data-phase='2']")).toHaveAttribute("aria-current", "step");
  await expect(page.locator(".j-map-line[data-vertical='true'] .j-map-station")).toHaveCount(9);

  for (const tab of ["case", "connections", "evidence"]) {
    const tabBtn = page.locator(`[data-tab="${tab}"]`);
    await tabBtn.focus();
    await expect(tabBtn).toBeFocused();
    await tabBtn.click();
    await expect(tabBtn).toHaveAttribute("aria-selected", "true");
  }

  await page.locator("#btnGoP3").click();
  await expect(page.locator("#phaseNav [data-phase='3']")).toHaveAttribute("aria-current", "step");
  await expect(page.locator("#btnDlDraft")).toBeVisible();
  await expect(page.locator("#btnDlJson")).toBeVisible();
});

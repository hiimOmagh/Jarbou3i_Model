import { test, expect } from "@playwright/test";
import fs from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { createWorkspace, createWorkspaceBundle } from "../src/core/workspace-contract.js";
import { PRODUCT_VERSION } from "./helpers/product-version.mjs";

async function importSourcedAndOpenExport(page, lang = "en") {
  await page.goto("./");
  await page.locator(`#lang${lang[0].toUpperCase()}${lang[1]}`).click();
  await page.locator("#inpAnswer").fill(JSON.stringify({
    analysis_id: `../../case:maritime-${lang}`,
    analysis_lens: "strategic",
    language: lang,
    subject: {
      title: "Sample Maritime Export",
      thesis: "Tariff incidence falls on regional importers.",
      whoWantsWhat: "Port authority seeks fee floor; shippers seek rebates.",
      whatChangesIt: "Audit of berth delay penalties.",
    },
    layers: [{ id: "interests", records: [{ id: "I1", title: "Fee revenue", detail: "Port fee floor", refs: ["E1"] }] }],
    connections: [{ from: "interests", to: "actors", note: "Fee link" }],
    sources: [{ id: "E1", title: "UNCTAD Liner Index", url: "https://unctad.org/topic/transport-and-trade-logistics", date: "2026-01-15" }],
    audit: [{ id: "N1", title: "Check berth audit", detail: "Read the audit before approving." }],
  }));
  await page.locator("#btnRunImport").click();
  await expect(page.locator("#phaseNav [data-phase='2']")).toHaveAttribute("aria-current", "step");
}

for (const lang of ["en", "ar", "fr"]) {
  test(`Working draft and human-approved HTML & JSON exports work cleanly in ${lang}`, async ({ page }, testInfo) => {
    await importSourcedAndOpenExport(page, lang);
    await page.locator("#btnGoP3").click();
    await expect(page.locator("#btnDlDraft")).toBeEnabled();
    await expect(page.locator("#btnSignoff")).toBeDisabled();

    // Download draft HTML first.
    const [draftDl] = await Promise.all([
      page.waitForEvent("download"),
      page.locator("#btnDlDraft").click(),
    ]);
    const draftPath = testInfo.outputPath(`${lang}-draft.html`);
    expect(draftDl.suggestedFilename()).toBe(`case-maritime-${lang}-draft.html`);
    await draftDl.saveAs(draftPath);
    const draftHtml = await fs.readFile(draftPath, "utf8");
    expect(draftHtml).toContain(`lang="${lang}"`);
    expect(draftHtml).toContain('data-publication-gate="needs_check"');
    expect(draftHtml).toContain(`meta name="app-version" content="${PRODUCT_VERSION}"`);

    // Settle evidence -> approve human sign-off -> verified HTML + JSON exports.
    await page.locator("#phaseNav [data-phase='2']").click();
    await page.locator('[data-tab="evidence"]').click();
    await page.locator("[data-ev-verify]").click();
    await expect(page.locator("#inspectorDialog")).toHaveAttribute("open", "");
    await page.locator("#btnInspVerify").click();
    await expect(page.locator("#inspectorDialog")).not.toHaveAttribute("open", "");
    await page.locator("[data-note-toggle]").click();

    await page.locator("#btnGoP3").click();
    await expect(page.locator("#btnSignoff")).toBeEnabled();
    await page.locator("#btnSignoff").click();
    await expect(page.locator("#btnDlVerified")).toBeEnabled();

    const [verifiedDl] = await Promise.all([
      page.waitForEvent("download"),
      page.locator("#btnDlVerified").click(),
    ]);
    const verifiedPath = testInfo.outputPath(`${lang}-verified.html`);
    await verifiedDl.saveAs(verifiedPath);
    const verifiedHtml = await fs.readFile(verifiedPath, "utf8");
    expect(verifiedHtml).toContain('data-publication-gate="approved"');

    await page.goto(pathToFileURL(verifiedPath).href);
    const payload = JSON.parse(await page.locator("#canonical-analysis").textContent());
    expect(payload.app_version).toBe(PRODUCT_VERSION);
    expect(payload.artifact).toBe("jarbou3i-workbench-analysis");
    expect(payload.analysis.subject.title).toBe("Sample Maritime Export");
    expect(await page.evaluate(() => document.documentElement.dir)).toBe(lang === "ar" ? "rtl" : "ltr");

    for (const width of [320, 390, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
    }
  });
}

test("restores analysis, evidence verification, and sign-off after reload", async ({ page }) => {
  await importSourcedAndOpenExport(page);
  await page.locator('[data-tab="evidence"]').click();
  await page.locator("[data-ev-verify]").click();
  await page.locator("#inpEvQuote").fill("Verified excerpt from the source.");
  await page.locator("#btnInspVerify").click();
  await page.locator("[data-note-toggle]").click();
  await page.locator("#btnGoP3").click();
  await page.locator("#btnSignoff").click();
  await expect(page.locator("#btnDlVerified")).toBeEnabled();

  await page.locator("#phaseNav [data-phase='1']").click();
  const example = page.locator("#btnSeeExample");
  await example.click();
  const replacement = page.getByRole("dialog", { name: "Replace with example?" });
  await expect(replacement).toBeVisible();
  await expect(page.locator("#appShell")).toHaveAttribute("inert", "");
  const cancel = replacement.getByRole("button", { name: "Cancel" });
  await expect(cancel).toBeFocused();
  await cancel.click();
  await expect(replacement).toBeHidden();
  await expect(example).toBeFocused();
  await expect(page.locator("#phaseNav [data-phase='1']")).toHaveAttribute("aria-current", "step");

  await page.reload();
  await expect(page.locator("#phaseNav [data-phase='2']")).toHaveAttribute("aria-current", "step");
  await expect(page.locator("main")).toContainText("Sample Maritime Export");
  await page.locator('[data-tab="evidence"]').click();
  await expect(page.locator(".j-ev-card")).toContainText("Verified excerpt from the source.");
  await expect(page.locator("[data-note-toggle]")).toHaveText("Reopen");
  await page.locator("#btnGoP3").click();
  await expect(page.locator("#btnDlVerified")).toBeEnabled();
});

test("re-importing an older backup explains why the local sign-off was kept", async ({ page }) => {
  await importSourcedAndOpenExport(page);
  await page.locator("#btnGoP3").click();
  const download = page.waitForEvent("download");
  await page.locator("#btnDlWorkspace").click();
  const backup = await fs.readFile(await (await download).path(), "utf8");

  await page.locator("#phaseNav [data-phase='2']").click();
  await page.locator("#tabEvBtn").click();
  await page.locator("[data-ev-verify]").click();
  await page.locator("#btnInspVerify").click();
  await page.locator("[data-note-toggle]").click();
  await page.locator("#btnGoP3").click();
  await page.locator("#btnSignoff").click();
  await expect(page.locator("#btnDlVerified")).toBeEnabled();

  await page.locator("#phaseNav [data-phase='1']").click();
  await page.locator("#inpAnswer").fill(backup);
  await page.locator("#btnRunImport").click();
  await expect(page.locator("#toast")).toHaveText("The review saved on this device was kept. The backup’s review was ignored.");
  await page.locator("#btnGoP3").click();
  await expect(page.locator("#btnDlVerified")).toBeEnabled();
});

test("startup restores the saved case before accepting example navigation", async ({ page }) => {
  await importSourcedAndOpenExport(page);
  await page.addInitScript(() => {
    const open = IDBFactory.prototype.open;
    IDBFactory.prototype.open = function (...args) {
      const request = open.apply(this, args);
      if (args[0] === "jarbou3i-model-workspaces") {
        Object.defineProperty(request, "onsuccess", {
          set(listener) {
            request.addEventListener("success", async () => {
              await new Promise((resolve) => { window.releaseWorkspaceRestore = resolve; });
              listener();
            });
          },
        });
      }
      return request;
    };
  });
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => typeof window.releaseWorkspaceRestore === "function");
  await expect(page.locator(".j-skeleton-heading")).toHaveCSS("animation-name", "j-pulse");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(page.locator(".j-skeleton-heading")).toHaveCSS("animation-name", "none");
  await page.locator("#btnMenu").evaluate((button) => button.click());
  await expect(page.locator("#displayMenu")).toBeHidden();
  await expect(page.locator("#regionHost")).toHaveAttribute("aria-busy", "true");

  await page.evaluate(() => window.releaseWorkspaceRestore());
  await expect(page.locator("main")).toContainText("Sample Maritime Export");
  await page.locator("#btnMenu").click();
  await page.locator("#btnMenuExample").click();
  const replacement = page.getByRole("dialog", { name: "Replace with example?" });
  await expect(replacement).toBeVisible();
  await replacement.getByRole("button", { name: "Replace", exact: true }).click();
  await expect(page.locator("#btnAskOwn")).toBeVisible();
});

async function replaceWithExample(page) {
  await page.locator("#btnMenu").click();
  await page.locator("#btnMenuExample").click();
  await page.getByRole("dialog", { name: "Replace with example?" })
    .getByRole("button", { name: "Replace", exact: true }).click();
}

test("the replacement example can reopen the saved analysis", async ({ page }) => {
  await importSourcedAndOpenExport(page);
  await replaceWithExample(page);
  await page.getByRole("button", { name: "Back to my analysis" }).click({ timeout: 5000 });
  await expect(page.locator("main")).toContainText("Sample Maritime Export");
  await expect(page.locator("#btnAskOwn")).toHaveCount(0);
});

test("asking your own question after replacing an analysis keeps it reachable on reload", async ({ page }) => {
  await importSourcedAndOpenExport(page);
  await replaceWithExample(page);
  await page.locator("#btnAskOwn").click();
  await expect(page.locator("#inpTopic")).toHaveValue("");
  await page.reload();
  await expect(page.locator("main")).toContainText("Sample Maritime Export");
});

test("asking your own question from a standalone example keeps an empty Ask on reload", async ({ page, context }) => {
  await page.goto("./");
  await page.locator("#btnSeeExample").click();
  await page.locator("#btnAskOwn").click();
  const otherTab = await context.newPage();
  await importSourcedAndOpenExport(otherTab);
  await page.reload();
  await expect(page.locator("#inpTopic")).toBeVisible();
  await expect(page.locator("#inpTopic")).toHaveValue("");
});

test("startup falls back to the latest workspace when the device selection was cleared", async ({ page, context }) => {
  await importSourcedAndOpenExport(page);
  await page.evaluate(() => {
    const settings = JSON.parse(localStorage.getItem("jarbou3i-model-settings"));
    localStorage.setItem("jarbou3i-model-settings", JSON.stringify({ ...settings, activeWorkspaceId: null }));
  });
  const otherTab = await context.newPage();
  await otherTab.goto("./");
  await expect(otherTab.locator("main")).toContainText("Sample Maritime Export");
});

test("a stale verification loads the other tab's review and allows later saves", async ({ page, context }) => {
  await importSourcedAndOpenExport(page);
  const staleTab = await context.newPage();
  await staleTab.goto("./");
  await staleTab.locator("#tabEvBtn").click();

  await page.locator("#tabEvBtn").click();
  await page.locator('[data-ev-act="E1:disputed"]').click();
  await expect(page.locator(".j-ev-card .j-status")).toHaveText("Disputed");

  await staleTab.locator("[data-ev-verify]").click();
  await staleTab.locator("#btnInspVerify").click();
  await expect(staleTab.locator("#toast")).toHaveText("Your last change was not saved because this workspace changed in another tab. The latest version is now open.", { timeout: 5000 });
  await expect(staleTab.locator("#tabEvBtn")).toHaveAttribute("aria-selected", "true");
  await expect(staleTab.locator(".j-ev-card .j-status")).toHaveText("Disputed");

  await staleTab.locator("[data-note-toggle]").click();
  await expect(staleTab.locator("[data-note-toggle]")).toHaveText("Reopen");
  await page.reload();
  await page.locator("#tabEvBtn").click();
  await expect(page.locator(".j-ev-card .j-status")).toHaveText("Disputed");
  await expect(page.locator("[data-note-toggle]")).toHaveText("Reopen");
});

for (const blocked of [false, true]) {
  test(`startup releases the workbench when IndexedDB ${blocked ? "is blocked" : "never responds"}`, async ({ page }) => {
    if (!blocked) await page.clock.install();
    await page.addInitScript((blocked) => {
      localStorage.setItem("jarbou3i-model-settings", JSON.stringify({ lang: "en" }));
      const open = IDBFactory.prototype.open;
      IDBFactory.prototype.open = function (name, ...args) {
        if (name !== "jarbou3i-model-workspaces") return open.call(this, name, ...args);
        window.workspaceOpenStarted = true;
        const request = {};
        if (blocked) queueMicrotask(() => request.onblocked?.());
        return request;
      };
    }, blocked);
    await page.goto("./", { waitUntil: "commit" });
    await page.waitForFunction(() => window.workspaceOpenStarted);
    if (!blocked) await page.clock.fastForward(5000);
    await expect(page.locator("#toast")).toHaveText("The last saved workspace could not be opened.", { timeout: 3000 });
    await expect(page.locator("#appShell")).not.toHaveAttribute("inert", "");
    await page.locator("#inpTopic").fill("A new question");
    await expect(page.locator("#inpTopic")).toHaveValue("A new question");
  });
}

for (const fromBundle of [false, true]) {
  test(`Import can be retried after storage stalls on a ${fromBundle ? "workspace backup" : "new analysis"}`, async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem("jarbou3i-model-settings", JSON.stringify({ lang: "en" }));
      sessionStorage.setItem("jarbou3i-tab-workspace", "");
      const open = IDBFactory.prototype.open;
      IDBFactory.prototype.open = function (name, ...args) {
        return name === "jarbou3i-model-workspaces" ? {} : open.call(this, name, ...args);
      };
      window.resumeWorkspaceStorage = () => { IDBFactory.prototype.open = open; };
    });
    const analysis = JSON.parse(await fs.readFile(new URL("../fixtures/sample-analysis-en.json", import.meta.url), "utf8"));
    const input = fromBundle ? await createWorkspaceBundle(await createWorkspace({ analysis })) : analysis;
    await page.goto("./");
    await page.locator("#inpAnswer").fill(JSON.stringify(input));
    const importButton = page.locator("#btnRunImport");
    await importButton.click();
    await expect(importButton).toBeDisabled();
    await expect(page.locator("#toast")).toHaveText("Changes could not be saved to this device.", { timeout: 8000 });
    await expect(importButton).toBeEnabled();

    await page.evaluate(() => window.resumeWorkspaceStorage());
    await importButton.click();
    await expect(page.locator("main")).toContainText(analysis.subject.title);
  });
}

test("pasting an alpha.58 workspace bundle restores its canonical analysis", async ({ page }) => {
  const analysis = JSON.parse(await fs.readFile(new URL("../fixtures/sample-analysis-en.json", import.meta.url), "utf8"));
  const workspace = await createWorkspace({ analysis, answerBoundary: { access: "web", sources: [] } });
  const bundle = await createWorkspaceBundle(workspace);
  await page.goto("./");
  await page.locator("#langEn").click();
  await page.locator("#inpAnswer").fill(JSON.stringify(bundle));
  await page.locator("#btnRunImport").click();
  await expect(page.locator("main")).toContainText(analysis.subject.title);

  await page.locator("#btnGoP3").click();
  const download = page.waitForEvent("download");
  await page.locator("#btnDlWorkspace").click();
  const saved = JSON.parse(await fs.readFile(await (await download).path(), "utf8"));
  expect(saved.workspace).toEqual(workspace);

  await page.reload();
  await expect(page.locator("main")).toContainText(analysis.subject.title);
});

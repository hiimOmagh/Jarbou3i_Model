import { test, expect } from "@playwright/test";
import fs from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { createWorkspace, createWorkspaceBundle } from "../src/core/workspace-contract.js";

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
    expect(draftHtml).toContain('meta name="app-version" content="0.1.0"');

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
    expect(payload.app_version).toBe("0.1.0");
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

test("asking your own question clears the active workspace across reloads", async ({ page }) => {
  await importSourcedAndOpenExport(page);
  await page.locator("#btnMenu").click();
  await page.locator("#btnMenuExample").click();
  await page.getByRole("dialog", { name: "Replace with example?" })
    .getByRole("button", { name: "Replace", exact: true }).click();
  await page.locator("#btnAskOwn").click();
  await page.reload();
  await expect(page.locator("#inpTopic")).toBeVisible();
  await expect(page.locator("#inpTopic")).toHaveValue("");
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("jarbou3i-model-settings")).activeWorkspaceId)).toBeNull();
});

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

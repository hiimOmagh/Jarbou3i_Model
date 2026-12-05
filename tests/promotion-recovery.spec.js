import { test, expect } from "@playwright/test";
import fs from "node:fs/promises";
import { holdStartupRestore } from "./helpers/browser-persistence.js";

// Seed the actual first workspace write; deliberately omit the second dossier
// write. The page must recover through its normal saved-work opening path.
async function seed(page, mode, lens = "strategic") {
  const sample = JSON.parse(await fs.readFile(new URL(`../fixtures/sample-analysis-${lens === "strategic" ? "en" : "bio-en"}.json`, import.meta.url)));
  return page.evaluate(async ({ sample, mode }) => {
    const d = await import("./src/core/research-dossier.js");
    const w = await import("./src/core/workspace-contract.js");
    const s = await import("./src/core/workspace-storage.js");
    const p = await import("./src/core/promotion.js");
    const { commitResolution } = await import("./src/core/resolution-transaction.js");
    const repo = d.createDossierRepository({ backend: d.createIndexedDbDossierBackend() });
    const workspaces = s.createWorkspaceRepository({ backend: s.createIndexedDbWorkspaceBackend() });
    try {
      const original = await w.createWorkspace({ analysis: sample });
      let dossier = await d.createDossier({ framing: { question: "Recover the saved pointer" } });
      dossier = await d.addSource(dossier, { title: "Report", url: "https://example.org/report" });
      dossier = await d.addExcerpt(dossier, dossier.sources[0].source_id, { text: "Checked excerpt", locator: "p. 3" });
      dossier = await d.checkExcerpt(dossier, dossier.excerpts[0], { status: "matches", reason: "Read the page" });
      dossier = await d.linkAnalysis(dossier, { workspace_id: original.workspace_id, revision_id: original.head_revision_id, payload_checksum: original.revisions[0].payload_checksum });
      const basis = { text: "Checked excerpt", locator: "p. 3", source: { title: "Report", url: "https://example.org/report", source_date: "" } };
      const payload = structuredClone(sample);
      payload.evidence.items.push({ ...payload.evidence.items[0], id: "E999", claim: "Checked excerpt", source_title: "Report", source_url: "https://example.org/report" });
      const context = { dossier_id: dossier.dossier_id, excerpt_id: dossier.excerpts[0].excerpt_id, source_id: dossier.sources[0].source_id, evidence_id: "E999", kind: "new", basis };
      const validate = () => ({ valid: true, errors: [], warnings: [] });
      const prepared = await p.preparePromotion(original, payload, { validate, dossier, promotion: context });
      let workspace = await commitResolution(prepared.workspace, prepared.proposal, { validate, reviewer: { reviewer_id: "local", display_name: "Analyst" }, rationale: "Checked and approved", approved: true });
      if (mode === "latest-filled") {
        for (const date of ["2025-01-01", "2026-01-01"]) {
          const filled = structuredClone(workspace.working_draft.canonical_payload);
          filled.evidence.items.at(-1).source_date = date;
          const next = await p.preparePromotion(workspace, filled, { validate, dossier, promotion: { ...context, kind: "fill" } });
          workspace = await commitResolution(next.workspace, next.proposal, { validate, reviewer: { reviewer_id: "local", display_name: "Analyst" }, rationale: "Fill", approved: true });
        }
        dossier = await d.addPromotion(dossier, context.excerpt_id, { workspace_id: workspace.workspace_id, revision_id: workspace.head_revision_id, evidence_id: "E999", kind: "fill" }, basis);
      }
      if (mode === "duplicate") workspace.metadata.promotion_receipts.push(structuredClone(workspace.metadata.promotion_receipts[0]));
      if (mode === "conflict") dossier = await d.addPromotion(dossier, context.excerpt_id, { workspace_id: workspace.workspace_id, revision_id: original.head_revision_id, evidence_id: "E999", kind: "fill" }, basis);
      if (mode === "removed-source") dossier = await d.removeSource(dossier, dossier.sources[0], dossier.excerpts);
      if (mode === "uncommitted") {
        original.metadata.promotion_receipts = prepared.workspace.metadata.promotion_receipts;
      }
      await workspaces.create(mode === "uncommitted" ? original : workspace);
      await repo.create(dossier);
      let other = await d.createDossier({ framing: { question: "Other case stays separate" } });
      await repo.create(other);
      sessionStorage.clear();
      return { workspaceId: workspace.workspace_id, dossierId: dossier.dossier_id, beforeWorkspace: w.canonicalStringify(mode === "uncommitted" ? original : workspace), otherId: other.dossier_id, other: w.canonicalStringify(other) };
    } finally { repo.close(); workspaces.close(); }
  }, { sample, mode });
}
async function read(page, seeded) {
  return page.evaluate(async ids => {
    const d = await import("./src/core/research-dossier.js");
    const s = await import("./src/core/workspace-storage.js");
    const { canonicalStringify } = await import("./src/core/workspace-contract.js");
    const repo = d.createDossierRepository({ backend: d.createIndexedDbDossierBackend() });
    const workspaces = s.createWorkspaceRepository({ backend: s.createIndexedDbWorkspaceBackend() });
    try {
      const dossier = await repo.get(ids.dossierId);
      return { dossier: canonicalStringify(dossier), pointers: dossier.excerpts?.[0]?.promotions || [], workspace: canonicalStringify(await workspaces.get(ids.workspaceId)), other: canonicalStringify(await repo.get(ids.otherId)) };
    } finally { repo.close(); workspaces.close(); }
  }, seeded);
}
async function reopen(page, id, startup) {
  await page.reload();
  await startup.waitUntilHeld();
  await startup.release();
  await page.locator("#langEn").click();
  if (!(await page.locator("#reviewPanel").isVisible())) {
    await page.locator(".j-resume-work").click();
    await page.locator(`[data-workspace-open="${id}"]`).click();
    await page.locator("#workspaceClose").click();
  }
  await expect(page.locator("#reviewPanel")).toBeVisible();
  const summary = page.locator("#case-evidence [data-case-sources] > summary");
  if (await summary.count()) await summary.click();
}
for (const [mode, lens] of [["interrupted", "strategic"], ["interrupted", "biopolitical"], ["duplicate", "strategic"], ["conflict", "strategic"], ["uncommitted", "strategic"], ["removed-source", "strategic"], ["latest-filled", "strategic"], ["failed-save", "strategic"]]) {
  test(`${lens}/${mode}: promotion proof survives reload without canonical edits`, async ({ page }) => {
    const startup = await holdStartupRestore(page);
    await page.goto("./");
    await startup.waitUntilHeld();
    await startup.release();
    const seeded = await seed(page, mode, lens);
    if (mode === "failed-save") await page.addInitScript(() => {
      if (sessionStorage.getItem("promotion-save-refused")) return;
      sessionStorage.setItem("promotion-save-refused", "yes");
      const put = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function (...args) {
        if (this.name === "dossiers") throw new DOMException("Disk refused", "UnknownError");
        return put.apply(this, args);
      };
    });
    await reopen(page, seeded.workspaceId, startup);
    const repaired = await read(page, seeded);
    expect(repaired.workspace).toBe(seeded.beforeWorkspace);
    expect(repaired.other).toBe(seeded.other);
    if (["conflict", "uncommitted", "failed-save"].includes(mode)) {
      await expect(page.locator("[data-promote-repair]")).toBeVisible();
      expect(repaired.pointers).toHaveLength(mode === "conflict" ? 1 : 0);
      if (mode === "conflict") expect(repaired.pointers[0].kind).toBe("fill");
    } else if (mode === "removed-source") {
      expect(repaired.pointers).toHaveLength(0);
      await expect(page.locator("[data-promote-repair]")).toHaveCount(0);
    } else {
      expect(repaired.pointers).toHaveLength(1);
      await expect(page.locator("[data-promote-pointer]")).toHaveCount(1);
      await expect(page.locator("[data-promote-repair]")).toHaveCount(0);
    }
    await reopen(page, seeded.workspaceId, startup);
    const again = await read(page, seeded);
    if (mode === "failed-save") {
      expect(again.pointers).toHaveLength(1);
      expect(again.workspace).toBe(seeded.beforeWorkspace);
      await expect(page.locator("[data-promote-repair]")).toHaveCount(0);
      await reopen(page, seeded.workspaceId, startup);
      expect(await read(page, seeded)).toEqual(again);
    } else expect(again).toEqual(repaired);
  });
}

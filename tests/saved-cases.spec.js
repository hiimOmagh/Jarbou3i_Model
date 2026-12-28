import { expect, test } from "@playwright/test";
import fs from "node:fs/promises";

async function seedCases(page) {
  return page.evaluate(async () => {
    const { normalizeAnalysis } = await import("./src/core/mvp-parser.js");
    const { createWorkbenchWorkspaces } = await import("./src/core/mvp-workspace.js");
    const workspaces = createWorkbenchWorkspaces();
    try {
      const create = (raw, access) => workspaces.create(raw, normalizeAnalysis(raw, { sourceAccess: access }), access, [], {
        pairId: "library-pair",
      });
      const draft = await create({
        analysis_id: "health", analysis_lens: "biopolitical", language: "en",
        subject: { title: "Health triage" },
      }, "none");
      const reviewed = await create({
        analysis_id: "trade", analysis_lens: "strategic", language: "en",
        subject: { title: "Regional trade", context: "Ports and shipping" },
        sources: [
          { id: "E1", title: "Shipping report", url: "https://example.org/report" },
          { id: "E2", title: "Waived source" },
        ],
      }, "web");
      reviewed.analysis.evidence[0].status = "verified";
      reviewed.analysis.evidence[1].status = "waived";
      await workspaces.saveReview(reviewed, true);
      return { draft: draft.workspace.workspace_id, reviewed: reviewed.workspace.workspace_id };
    } finally {
      workspaces.repository.close();
    }
  });
}

function storedRecords(page) {
  return page.evaluate(async () => {
    const { createIndexedDbWorkspaceBackend } = await import("./src/core/workspace-storage.js");
    const backend = createIndexedDbWorkspaceBackend();
    try {
      return await backend.list();
    } finally {
      backend.close();
    }
  });
}

test("saved cases can be found, opened, exported, deleted, and imported again", async ({ page }) => {
  await page.goto("./");
  const header = page.locator("#btnCases");
  const guide = page.locator("#btnAskOpenLib");
  const dialog = page.locator('#casesDialog[data-sheet="side"]');
  const search = dialog.locator("#inpCasesSearch");
  const rows = dialog.locator("[data-case-id]");
  const file = dialog.locator("#inpBundleFile");
  const feedback = dialog.locator("#casesFeedback");

  await guide.click();
  await expect(dialog).toBeVisible();
  await expect(search).toBeFocused();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  expect((await dialog.boundingBox()).x).toBeLessThan(2);
  await expect(dialog.locator("#casesEmpty")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(guide).toBeFocused();

  const ids = await seedCases(page);
  await page.reload();
  await expect(header).toHaveAttribute("data-case-count", "2");
  await page.locator("#langFr").click();
  await header.click();
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
  expect((await dialog.boundingBox()).x).toBeGreaterThan(2);

  const approved = dialog.locator(`[data-case-id="${ids.reviewed}"]`);
  const draft = dialog.locator(`[data-case-id="${ids.draft}"]`);
  await expect(approved).toHaveAttribute("data-gate", "approved");
  await expect(draft).toHaveAttribute("data-gate", "conceptual");
  await search.fill("shipping");
  await expect(rows).toHaveCount(1);
  await expect(approved).toBeVisible();
  await search.fill(ids.draft);
  await expect(rows).toHaveCount(1);
  await expect(draft).toBeVisible();
  await search.clear();
  await dialog.locator('#casesLensFilters [data-case-filter="biopolitical"]').click();
  await expect(draft).toBeVisible();
  await dialog.locator('#casesGateFilters [data-case-filter="approved"]').click();
  await expect(rows).toHaveCount(0);
  await expect(dialog.locator("#casesEmpty")).toBeVisible();
  await dialog.locator('#casesLensFilters [data-case-filter="all"]').click();
  await expect(approved).toBeVisible();

  await approved.locator('[data-case-action="open"]').click();
  await expect(dialog).toBeHidden();
  await expect(page.locator('#phaseNav [data-phase="2"]')).toHaveAttribute("aria-current", "step");
  await expect(page.locator("#mainContent")).toBeFocused();
  await header.click();
  await expect(approved).toHaveAttribute("data-active", "true");

  const [download] = await Promise.all([
    page.waitForEvent("download"),
    approved.locator('[data-case-action="export"]').click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/-bundle\.json$/);
  const bundle = JSON.parse(await fs.readFile(await download.path(), "utf8"));
  expect(bundle.artifact).toBe("jarbou3i-workspace-bundle");
  expect(bundle.workspace.workspace_id).toBe(ids.reviewed);
  expect(bundle.workspace.metadata.pairId).toBe("library-pair");
  expect(bundle.workspace.metadata.workbench_review.approved).toBe(true);

  await approved.locator('[data-case-action="delete"]').click();
  await expect(approved.locator("[data-case-confirm]")).toBeVisible();
  await approved.locator('[data-case-action="cancel"]').click();
  await expect(approved.locator("[data-case-confirm]")).toHaveCount(0);
  await expect(header).toHaveAttribute("data-case-count", "2");
  await approved.locator('[data-case-action="delete"]').click();
  await approved.locator('[data-case-action="confirm"]').click();
  await expect(approved).toHaveCount(0);
  await expect(header).toHaveAttribute("data-case-count", "1");
  const remaining = await storedRecords(page);
  expect(remaining.map((record) => record.workspace_id)).toEqual([ids.draft]);

  const damaged = structuredClone(bundle);
  damaged.workspace.metadata.title = "Altered after export";
  const upload = async (name, value) => {
    const path = test.info().outputPath(name);
    await fs.writeFile(path, JSON.stringify(value));
    await file.setInputFiles(path);
  };
  await upload("damaged-case-bundle.json", damaged);
  await expect(feedback).toHaveAttribute("data-state", "error");
  expect(await storedRecords(page)).toEqual(remaining);
  await upload("case-bundle.json", bundle);
  await expect(feedback).toHaveAttribute("data-state", "success");
  await expect(header).toHaveAttribute("data-case-count", "2");
  await expect(approved).toHaveAttribute("data-gate", "needs_check");
  await expect(draft).toHaveAttribute("data-active", "true");
  const imported = (await storedRecords(page)).find((record) => record.workspace_id === ids.reviewed);
  expect(imported.metadata.workbench_review.approved).toBe(false);
  expect(imported.metadata.workbench_review.evidence.map(({ status }) => status)).toEqual(["unverified", "unverified"]);
  expect(imported.revisions).toEqual(bundle.workspace.revisions);
  await upload("case-bundle.json", bundle);
  await expect(feedback).toHaveAttribute("data-message", "casesDuplicate");
  expect(await storedRecords(page)).toHaveLength(2);
  await page.reload();
  await expect(header).toHaveAttribute("data-case-count", "2");
});

test("a case changed after confirmation opened stays saved", async ({ page }) => {
  await page.goto("./");
  const ids = await seedCases(page);
  await page.locator("#btnCases").click();
  const row = page.locator(`[data-case-id="${ids.reviewed}"]`);
  await row.locator('[data-case-action="delete"]').click();

  await page.evaluate(async (id) => {
    const { createWorkspaceRepository, createIndexedDbWorkspaceBackend } = await import("./src/core/workspace-storage.js");
    const { createIndexedDbRecoveryBackend } = await import("./src/core/recovery-journal.js");
    const repository = createWorkspaceRepository({ backend: createIndexedDbWorkspaceBackend() });
    const recovery = createIndexedDbRecoveryBackend();
    try {
      await recovery.put({ workspace_id: id });
      const workspace = await repository.get(id);
      await repository.replace({ ...workspace, repository_revision: workspace.repository_revision + 1 }, {
        expectedRevision: workspace.repository_revision,
      });
    } finally {
      repository.close();
      recovery.close();
    }
  }, ids.reviewed);

  await row.locator('[data-case-action="confirm"]').click();
  await expect(page.locator("#casesFeedback")).toHaveAttribute("data-state", "error");
  await expect(row.locator('[data-case-action="delete"]')).toBeFocused();
  expect((await storedRecords(page)).find((record) => record.workspace_id === ids.reviewed).repository_revision).toBe(3);

  const recoveryExists = () => page.evaluate(async (id) => {
    const { createIndexedDbRecoveryBackend } = await import("./src/core/recovery-journal.js");
    const backend = createIndexedDbRecoveryBackend();
    try {
      return Boolean(await backend.get(id));
    } finally {
      backend.close();
    }
  }, ids.reviewed);
  expect(await recoveryExists()).toBe(true);
  await row.locator('[data-case-action="delete"]').click();
  await row.locator('[data-case-action="confirm"]').click();
  await expect(row).toHaveCount(0);
  expect(await recoveryExists()).toBe(false);
});

test("deleting the selected case in Ask preserves the new draft", async ({ page }) => {
  await page.goto("./");
  const ids = await seedCases(page);
  await page.reload();
  await expect(page.locator('#phaseNav [data-phase="2"]')).toHaveAttribute("aria-current", "step");
  await page.locator('#phaseNav [data-phase="1"]').click();
  await page.locator("#inpTopic").fill("A separate question");
  await page.locator(".j-more-opts summary").click();
  await page.locator("#inpContext").fill("Context for a new question");
  await page.locator("#inpAnswer").fill('{"draft":true}');
  await page.locator("#btnCases").click();
  const dialog = page.locator("#casesDialog");
  const selected = dialog.locator("[data-active=true]");
  await expect(selected).toHaveAttribute("data-case-id", ids.reviewed);
  await selected.locator('[data-case-action="delete"]').click();
  await selected.locator('[data-case-action="confirm"]').click();
  await expect(dialog.locator(`[data-case-id="${ids.draft}"]`)).toHaveAttribute("data-active", "false");
  await expect(dialog.locator(`[data-case-id="${ids.reviewed}"]`)).toHaveCount(0);
  await dialog.locator("#btnDoneCases").click();
  await expect(page.locator('#phaseNav [data-phase="1"]')).toHaveAttribute("aria-current", "step");
  await expect(page.locator("#inpTopic")).toHaveValue("A separate question");
  await expect(page.locator("#inpContext")).toHaveValue("Context for a new question");
  await expect(page.locator("#inpAnswer")).toHaveValue('{"draft":true}');
});

test("deleting the selected case from Explore keeps the unsaved Ask draft", async ({ page }) => {
  await page.goto("./");
  const ids = await seedCases(page);
  await page.reload();
  await page.locator('#phaseNav [data-phase="1"]').click();
  await page.locator("#inpTopic").fill("A separate question");
  await page.locator("#inpAnswer").fill('{"draft":true}');
  await page.locator('#phaseNav [data-phase="2"]').click();
  await page.locator("#btnCases").click();
  const dialog = page.locator("#casesDialog");
  const selected = dialog.locator(`[data-case-id="${ids.reviewed}"]`);
  await selected.locator('[data-case-action="delete"]').click();
  await selected.locator('[data-case-action="confirm"]').click();
  await expect(selected).toHaveCount(0);
  await dialog.locator("#btnDoneCases").click();
  await expect(page.locator('#phaseNav [data-phase="1"]')).toHaveAttribute("aria-current", "step");
  await expect(page.locator("#inpTopic")).toHaveValue("A separate question");
  await expect(page.locator("#inpAnswer")).toHaveValue('{"draft":true}');
});

test("opening a saved case asks before discarding Ask inputs and then clears them", async ({ page }) => {
  await page.goto("./");
  const ids = await seedCases(page);
  await page.locator("#inpTopic").fill("Unsaved trade question");
  await page.locator(".j-more-opts summary").click();
  await page.locator("#inpContext").fill("Draft context");
  await page.locator('input[name="srcAccess"][value="provided"]').check();
  await page.locator("#btnAddSrc").click();
  await page.locator("#sourceTitle0").fill("Draft-only source");
  await page.locator("#inpAnswer").fill("Unsaved answer");

  await page.locator("#btnCases").click();
  const dialog = page.locator("#casesDialog");
  const row = dialog.locator(`[data-case-id="${ids.reviewed}"]`);
  await row.locator('[data-case-action="open"]').click();
  await expect(row.locator("[data-case-open-confirm]")).toBeVisible();
  await row.locator('[data-case-action="keep-draft"]').click();
  await expect(dialog).toBeVisible();
  await dialog.locator("#btnDoneCases").click();
  await expect(page.locator("#inpAnswer")).toHaveValue("Unsaved answer");
  await expect(page.locator("#sourceTitle0")).toHaveValue("Draft-only source");

  await page.locator("#btnCases").click();
  await row.locator('[data-case-action="open"]').click();
  await row.locator('[data-case-action="discard-draft"]').click();
  await expect(dialog).toBeHidden();
  await page.locator('#phaseNav [data-phase="1"]').click();
  await expect(page.locator("#inpContext")).toHaveValue("");
  await expect(page.locator("#inpAnswer")).toHaveValue("");
  await page.locator('input[name="srcAccess"][value="provided"]').check();
  await expect(page.locator("#sourceTitle0")).toHaveCount(0);
});

test("reload returns to Ask when another tab deleted the selected case", async ({ page, context }) => {
  await page.goto("./");
  const ids = await seedCases(page);
  await page.reload();
  await expect(page.locator('#phaseNav [data-phase="2"]')).toHaveAttribute("aria-current", "step");
  const otherTab = await context.newPage();
  await otherTab.goto("./");
  await otherTab.evaluate(async (id) => {
    const { createWorkbenchWorkspaces } = await import("./src/core/mvp-workspace.js");
    const workspaces = createWorkbenchWorkspaces();
    try {
      await workspaces.remove(id, { expectedRevision: 2 });
    } finally {
      workspaces.repository.close();
    }
  }, ids.reviewed);
  await otherTab.close();
  await page.reload();
  await expect(page.locator('#phaseNav [data-phase="1"]')).toHaveAttribute("aria-current", "step");
  await expect(page.locator("#toast")).toHaveAttribute("data-open", "true");
  await expect(page.locator("#toast")).toHaveAttribute("data-tone", "warn");
  await expect(page.locator("#btnCases")).toHaveAttribute("data-case-count", "1");
  // A second reload stays on Ask instead of opening another case.
  await page.reload();
  await expect(page.locator("#btnCases")).toHaveAttribute("data-case-count", "1");
  await expect(page.locator('#phaseNav [data-phase="1"]')).toHaveAttribute("aria-current", "step");
});

test("opening a saved case also confirms when an analysis could only be kept in memory", async ({ page }) => {
  await page.goto("./");
  const ids = await seedCases(page);
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args) {
      if (this.name === "workspaces") throw new DOMException("Test quota failure", "QuotaExceededError");
      return put.apply(this, args);
    };
  });
  await page.locator("#inpAnswer").fill(JSON.stringify({ subject: { title: "Unsaved in memory" } }));
  await page.locator("#btnRunImport").click();
  await expect(page.locator('#phaseNav [data-phase="2"]')).toHaveAttribute("aria-current", "step");
  // Clear the pasted draft text to isolate the in-memory analysis guard.
  await page.locator('#phaseNav [data-phase="1"]').click();
  await page.locator("#inpAnswer").clear();
  await page.locator('#phaseNav [data-phase="2"]').click();

  await page.locator("#btnCases").click();
  const dialog = page.locator("#casesDialog");
  const row = dialog.locator(`[data-case-id="${ids.reviewed}"]`);
  await row.locator('[data-case-action="open"]').click();
  await expect(row.locator("[data-case-open-confirm]")).toBeVisible();
  await row.locator('[data-case-action="keep-draft"]').click();
  await expect(dialog).toBeVisible();
  await expect(dialog.locator("[data-active=true]")).toHaveCount(0);
});

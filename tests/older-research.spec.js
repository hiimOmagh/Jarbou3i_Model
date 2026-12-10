import { expect, test } from "@playwright/test";
import fs from "node:fs/promises";
import { readDatabaseVersions } from "./helpers/browser-persistence.js";

const dossierDatabase = "jarbou3i-model-dossiers";

async function seedOlderResearch(page) {
  const analysis = JSON.parse(await fs.readFile(new URL("../fixtures/sample-analysis-en.json", import.meta.url), "utf8"));
  return page.evaluate(async (analysis) => {
    const { createWorkspace } = await import("./src/core/workspace-contract.js");
    const { createWorkspaceRepository, createIndexedDbWorkspaceBackend } = await import("./src/core/workspace-storage.js");
    const { createDossier, linkAnalysis, createDossierRepository, createIndexedDbDossierBackend } = await import("./src/core/research-dossier.js");
    const workspace = await createWorkspace({
      analysis,
      manifest: { id: "strategic", contractId: "strategic-analysis-v1", schemaVersion: analysis.schema_version },
    });
    const workspaceRepository = createWorkspaceRepository({ backend: createIndexedDbWorkspaceBackend() });
    const dossierBackend = createIndexedDbDossierBackend();
    const dossierRepository = createDossierRepository({ backend: dossierBackend });
    try {
      await workspaceRepository.create(workspace);
      const dossier = await linkAnalysis(await createDossier({ framing: { question: "Who governs access?" } }), {
        workspace_id: workspace.workspace_id,
        revision_id: workspace.imported_revision_id,
        payload_checksum: workspace.revisions[0].payload_checksum,
      });
      await dossierRepository.create(dossier);
      const damaged = await createDossier();
      damaged.checksum.value = "damaged";
      await dossierBackend.put(damaged);
      return { workspace, dossier: await dossierBackend.get(dossier.dossier_id), damaged };
    } finally {
      workspaceRepository.close();
      dossierRepository.close();
    }
  }, analysis);
}

test("saves older research with its linked workspace and remembers the notice", async ({ page }) => {
  await page.goto("./");
  await page.locator("#langEn").click();
  const { workspace, dossier, damaged } = await seedOlderResearch(page);
  expect((await readDatabaseVersions(page))[dossierDatabase]).toBe(1);
  await page.reload();

  const notice = page.locator("#olderResearchNotice");
  await expect(notice).toBeVisible();
  await notice.getByRole("button", { name: "Show it" }).click();
  const dialog = page.getByRole("dialog", { name: "Your older research" });
  await expect(dialog).toBeVisible();
  const verifiedRow = dialog.getByRole("listitem").filter({ hasText: "Who governs access?" });
  await expect(verifiedRow).toBeVisible();
  await expect(page.locator("#appShell")).toHaveJSProperty("inert", true);
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    verifiedRow.getByRole("button", { name: "Save to file" }).click(),
  ]);
  const archive = JSON.parse(await fs.readFile(await download.path(), "utf8"));
  expect(archive.dossier).toEqual(dossier);
  expect(archive.workspaces.map((bundle) => bundle.workspace)).toEqual([workspace]);

  const damagedRow = dialog.getByRole("listitem").filter({ hasText: "This research could not be checked." });
  const [rawDownload] = await Promise.all([
    page.waitForEvent("download"),
    damagedRow.getByRole("button", { name: "Save to file" }).click(),
  ]);
  expect(JSON.parse(await fs.readFile(await rawDownload.path(), "utf8"))).toEqual(damaged);
  await expect(dialog.getByRole("status")).toContainText("Only the stored research record was saved.");

  await dialog.getByRole("button", { name: "Close", exact: true }).first().click();
  await expect(page.locator("#appShell")).toHaveJSProperty("inert", false);
  await expect(page.locator("#btnMenu")).toBeFocused();
  await page.reload();
  await page.locator("#btnMenu").click();
  await expect(page.locator("#btnMenuOlderResearch")).toBeVisible();
  await expect(notice).toBeHidden();
});

test("exporting all workspaces on a fresh profile leaves the dossier database absent", async ({ page }) => {
  await page.goto("./");
  await page.locator("#langEn").click();
  await page.locator("#btnMenu").click();
  await expect(page.locator("#btnMenuOlderResearch")).toBeHidden();
  const exportAll = page.locator("#btnMenuExportAll");
  await expect(exportAll).toBeVisible();
  await exportAll.click();
  await expect(page.getByRole("status")).toContainText("No saved workspaces");
  expect(await readDatabaseVersions(page)).not.toHaveProperty(dossierDatabase);
});

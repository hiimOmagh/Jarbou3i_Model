import { expect, test } from "@playwright/test";
import fs from "node:fs/promises";
import { BIOPOLITICAL_FINDING, CONTEXT, STRATEGIC_FINDING, TOPIC, lensFixture } from "./helpers/lens-interchange.js";

const phase = (page, step) => page.locator(`#phaseNav [data-phase="${step}"]`);
const radio = (page, lens) => page.locator(`#lensSeg [data-lens-option="${lens}"]`);

async function changeStoredCase(page, action, lens) {
  await page.evaluate(async ({ action, lens }) => {
    const { createIndexedDbWorkspaceBackend, createWorkspaceRepository } = await import("./src/core/workspace-storage.js");
    const repository = createWorkspaceRepository({ backend: createIndexedDbWorkspaceBackend() });
    try {
      const { workspace_id: id, repository_revision: revision } = (await repository.list())
        .find((entry) => entry.analysis_identity.lens_id === lens);
      if (action === "delete") {
        await repository.remove(id, { expectedRevision: revision });
      } else {
        const workspace = await repository.get(id);
        workspace.metadata.archived_at = new Date().toISOString();
        workspace.repository_revision += 1;
        await repository.replace(workspace, { expectedRevision: revision });
      }
    } finally {
      repository.close();
    }
  }, { action, lens });
}

async function importAnswer(page, answer) {
  await page.locator("#inpAnswer").fill(JSON.stringify(answer));
  await page.locator("#btnRunImport").click();
  await expect(phase(page, 2)).toHaveAttribute("aria-current", "step");
}

async function verifySource(page) {
  await page.locator("#tabEvBtn").click();
  await page.locator('[data-ev-verify="E1"]').click();
  await page.locator("#btnInspVerify").click();
  await expect(page.locator("#inspectorDialog")).toBeHidden();
}

test.beforeEach(async ({ page }) => {
  await page.goto("./");
  await page.locator("#langEn").click();
  await importAnswer(page, lensFixture());
});

test("the handoff resumes on reload and each lens has its own gate", async ({ page }) => {
  await verifySource(page);
  await page.locator("#btnGoP3").click();
  await page.locator("#btnSignoff").click();
  await expect(page.locator("#btnDlVerified")).toBeEnabled();
  await phase(page, 2).click();

  await page.getByRole("button", { name: "Run other lens: Biopolitics" }).click();
  await expect(phase(page, 1)).toHaveAttribute("aria-current", "step");
  await page.reload();
  await expect(page.locator("#inpTopic")).toHaveValue(TOPIC);
  await expect(page.locator("#inpContext")).toHaveValue(CONTEXT);
  await expect(page.locator('input[name="lensChoice"][value="biopolitical"]')).toBeChecked();
  await expect(page.locator("#lensHandoffNote")).toBeVisible();
  await importAnswer(page, lensFixture("biopolitical"));

  const strategic = radio(page, "strategic");
  const bio = radio(page, "biopolitical");
  await expect(page.getByRole("radiogroup", { name: "Analysis lens" })).toBeVisible();
  await expect(strategic).toHaveAttribute("data-gate", "approved");
  await expect(bio).toHaveAttribute("aria-checked", "true");
  await expect(bio).toHaveAttribute("data-gate", "needs_check");
  await expect(strategic).toHaveAttribute("tabindex", "-1");
  const fold = page.locator(".j-partner-fold");
  await expect(fold.locator(".j-partner-body")).toBeHidden();
  await fold.getByText("What the other lens adds").click();
  await expect(fold.getByText(STRATEGIC_FINDING)).toBeVisible();

  await page.locator("#tabEvBtn").click();
  await page.locator('[data-ev-act="E1:waived"]').click();
  await expect(page.locator('[data-ev-verify="E1"]')).toBeVisible();
  await page.locator("#btnGoP3").click();
  await expect(page.locator("#btnSignoff")).toBeDisabled();
  await phase(page, 2).click();
  await verifySource(page);
  await expect(bio).toHaveAttribute("data-gate", "eligible");

  await bio.press("ArrowLeft");
  await expect(strategic).toHaveAttribute("aria-checked", "true");
  await expect(strategic).toBeFocused();
  await expect(bio).toHaveAttribute("data-gate", "eligible");
  await page.locator("#tabEvBtn").click();
  await page.locator('[data-ev-act="E1:unverified"]').click();
  await expect(strategic).toHaveAttribute("data-gate", "needs_check");
  await expect(bio).toHaveAttribute("data-gate", "eligible");
  await fold.getByText("What the other lens adds").click();
  await expect(fold.getByText(BIOPOLITICAL_FINDING)).toBeVisible();
  await fold.getByRole("button", { name: "Switch to Biopolitics" }).click();
  await expect(bio).toHaveAttribute("aria-checked", "true");
  await expect(bio).toBeFocused();
});

test("the paired controls work in Arabic RTL and French dark mode", async ({ page }) => {
  await page.locator("#btnRunOtherLens").click();
  await importAnswer(page, lensFixture("biopolitical"));
  await page.locator("#langAr").click();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.getByRole("radiogroup", { name: "زاوية التحليل" })).toBeVisible();
  await radio(page, "biopolitical").press("ArrowRight");
  await expect(radio(page, "strategic")).toHaveAttribute("aria-checked", "true");
  await page.locator("#langFr").click();
  await expect(page.getByRole("radiogroup", { name: "Angle d’analyse" })).toBeVisible();
  await page.locator("#btnMenu").click();
  await page.locator("#btnThemeDark").click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.locator(".j-partner-fold").getByText("Ce que l’autre angle apporte")).toBeVisible();
  const problems = await page.evaluate(async () => {
    const { checkContracts } = await import("./src/ui/contracts.js");
    return checkContracts(document.getElementById("lensInterchange"));
  });
  expect(problems).toEqual([]);
});

test("switching protects an Ask draft, and a deleted partner can be restored from its bundle", async ({ page }) => {
  await page.locator("#btnRunOtherLens").click();
  await importAnswer(page, lensFixture("biopolitical"));
  const strategic = radio(page, "strategic");
  const bio = radio(page, "biopolitical");
  await expect(strategic).toHaveAttribute("aria-checked", "false");

  await phase(page, 1).click();
  await page.locator("#inpAnswer").fill('{"draft":"keep this"}');
  await phase(page, 2).click();
  await strategic.click();
  await expect(page.locator("#btnKeepLens")).toBeFocused();
  await page.locator("#btnKeepLens").click();
  await expect(bio).toHaveAttribute("aria-checked", "true");
  await phase(page, 1).click();
  await expect(page.locator("#inpAnswer")).toHaveValue('{"draft":"keep this"}');
  await phase(page, 2).click();
  await strategic.click();
  await page.locator("#btnConfirmLens").click();
  await expect(strategic).toHaveAttribute("aria-checked", "true");

  await page.locator("#btnCases").click();
  const dialog = page.locator("#casesDialog");
  const partner = dialog.locator('[data-case-id][data-lens="biopolitical"]');
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    partner.locator('[data-case-action="export"]').click(),
  ]);
  const bundlePath = test.info().outputPath("paired-workspace.json");
  await download.saveAs(bundlePath);
  expect(JSON.parse(await fs.readFile(bundlePath, "utf8")).workspace.metadata.pairId).toBeTruthy();
  await partner.locator('[data-case-action="delete"]').click();
  await partner.locator('[data-case-action="confirm"]').click();
  await expect(partner).toHaveCount(0);
  await dialog.locator("#btnDoneCases").click();
  await expect(page.locator("#btnRunOtherLens")).toBeVisible();
  await expect(page.locator(".j-partner-fold")).toHaveCount(0);

  await page.locator("#btnCases").click();
  await dialog.locator("#inpBundleFile").setInputFiles(bundlePath);
  await expect(dialog.locator("#casesFeedback")).toHaveAttribute("data-state", "success");
  await dialog.locator("#btnDoneCases").click();
  await expect(strategic).toHaveAttribute("aria-checked", "true");
  await expect(bio).toHaveAttribute("data-gate", "needs_check");
});

test("abandoning a handoff or importing an unrelated answer leaves cases unpaired", async ({ page }) => {
  await page.locator("#btnRunOtherLens").click();
  await page.locator("#btnCancelLensHandoff").click();
  await page.reload();
  await expect(page.locator("#btnRunOtherLens")).toBeVisible();

  await page.locator("#btnRunOtherLens").click();
  const unrelated = lensFixture("biopolitical");
  unrelated.subject.title = "Local housing";
  await importAnswer(page, unrelated);
  await expect(page.locator("#btnCases")).toHaveAttribute("data-case-count", "2");
  await expect(page.locator("#lensSeg")).toHaveCount(0);

  await page.locator("#btnRunOtherLens").click();
  await page.locator("#inpTopic").fill("A different case");
  await expect(page.locator("#lensHandoffNote")).toHaveCount(0);
  await importAnswer(page, { ...lensFixture(), subject: { title: "A different case" } });
  await expect(page.locator("#btnCases")).toHaveAttribute("data-case-count", "3");
  await expect(page.locator("#lensSeg")).toHaveCount(0);
});

for (const errorCode of ["PAIR_UNAVAILABLE", "WRITE_CONFLICT"]) {
  test(`${errorCode} keeps the pasted answer available for an unpaired retry`, async ({ page }) => {
    await page.locator("#btnRunOtherLens").click();
    if (errorCode === "PAIR_UNAVAILABLE") {
      await changeStoredCase(page, "delete", "strategic");
    } else {
      await page.evaluate(() => {
        const originId = sessionStorage.getItem("jarbou3i-tab-workspace");
        const get = IDBObjectStore.prototype.get;
        IDBObjectStore.prototype.get = function (id) {
          const request = get.call(this, id);
          if (this.name === "workspaces" && this.transaction.mode === "readwrite" && id === originId) {
            // Present a newer origin revision at the atomic write check.
            request.addEventListener("success", () => { request.result.repository_revision += 1; });
            IDBObjectStore.prototype.get = get;
          }
          return request;
        };
      });
    }
    const pasted = JSON.stringify(lensFixture("biopolitical"));
    await page.locator("#inpAnswer").fill(pasted);
    await page.locator("#btnRunImport").click();
    await expect(page.locator("#toast")).toContainText("Import again to save this answer as a separate case.");
    await expect(page.locator("#lensHandoffNote")).toHaveCount(0);
    await expect(page.locator("#inpAnswer")).toHaveValue(pasted);
    const currentCount = errorCode === "PAIR_UNAVAILABLE" ? 0 : 1;
    await expect(page.locator("#btnCases")).toHaveAttribute("data-case-count", String(currentCount));
    await page.locator("#btnRunImport").click();
    await expect(phase(page, 2)).toHaveAttribute("aria-current", "step");
    await expect(page.locator("#btnCases")).toHaveAttribute("data-case-count", String(currentCount + 1));
    await expect(page.locator("#lensSeg")).toHaveCount(0);
  });
}

for (const action of ["delete", "archive"]) {
  test(`cancel keeps Ask open after origin ${action === "delete" ? "deletion" : "archiving"}`, async ({ page }) => {
    await page.locator("#btnRunOtherLens").click();
    await changeStoredCase(page, action, "strategic");
    await page.locator("#btnCancelLensHandoff").click();
    await expect(phase(page, 1)).toHaveAttribute("aria-current", "step");
    await expect(page.locator("#lensHandoffNote")).toHaveCount(0);
    await expect(page.locator("#inpTopic")).toBeFocused();
    await expect(page.locator("#btnCases")).toHaveAttribute("data-case-count", "0");
  });
}

test("run refuses to start a handoff from an archived origin", async ({ page }) => {
  await changeStoredCase(page, "archive", "strategic");
  await page.locator("#btnRunOtherLens").click();
  await expect(page.locator("#toast")).toHaveAttribute("data-tone", "crit");
  await expect(phase(page, 2)).toHaveAttribute("aria-current", "step");
  await expect(page.locator("#lensHandoffNote")).toHaveCount(0);
});

test("reload does not reopen an archived handoff origin", async ({ page }) => {
  await page.locator("#btnRunOtherLens").click();
  await expect(page.locator("#lensHandoffNote")).toBeVisible();
  await changeStoredCase(page, "archive", "strategic");
  await page.reload();
  await expect(page.locator("#toast")).toHaveAttribute("data-tone", "warn");
  await expect(phase(page, 1)).toHaveAttribute("aria-current", "step");
  await expect(phase(page, 1)).toHaveAttribute("data-done", "false");
  await expect(page.locator("#lensHandoffNote")).toHaveCount(0);
});

test("a stale partner refresh focuses the replacement action", async ({ page }) => {
  await page.locator("#btnRunOtherLens").click();
  await importAnswer(page, lensFixture("biopolitical"));
  await expect(radio(page, "strategic")).toBeVisible();
  await changeStoredCase(page, "delete", "strategic");
  await radio(page, "strategic").click();
  await expect(page.locator("#btnRunOtherLens")).toBeFocused();
  await expect(page.locator("#lensSeg")).toHaveCount(0);
});

test("topic matching ignores Unicode composition, Arabic tashkeel and tatweel", async ({ page }) => {
  const origin = lensFixture();
  origin.subject.title = "النقل Café";
  await phase(page, 1).click();
  await importAnswer(page, origin);
  await page.locator("#btnRunOtherLens").click();
  const equivalent = "النَّـقْل Cafe\u0301";
  await page.locator("#inpTopic").fill(equivalent);
  await expect(page.locator("#lensHandoffNote")).toBeVisible();
  const partner = lensFixture("biopolitical");
  partner.subject.title = equivalent;
  await importAnswer(page, partner);
  await expect(radio(page, "biopolitical")).toHaveAttribute("aria-checked", "true");
});

test("a copied topic survives a UI-language change and reload", async ({ page }) => {
  const origin = lensFixture();
  origin.subject.title = { en: TOPIC, fr: "Accès aux transports publics" };
  await phase(page, 1).click();
  await importAnswer(page, origin);
  await page.locator("#btnRunOtherLens").click();
  await expect(page.locator("#inpTopic")).toHaveValue(TOPIC);
  await page.locator("#langFr").click();
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("lang", "fr");
  await expect(page.locator("#inpTopic")).toHaveValue(TOPIC);
  await importAnswer(page, lensFixture("biopolitical"));
  await expect(radio(page, "biopolitical")).toHaveAttribute("aria-checked", "true");
});

test("the handoff prompt is English and the Arabic note uses case terminology", async ({ page }) => {
  await page.locator("#btnRunOtherLens").click();
  await page.locator("#langAr").click();
  const promptLine = `Use this exact value for subject.title: "${TOPIC}"`;
  await expect(page.locator("#promptOut")).toContainText(promptLine);
  await expect(page.locator("#lensHandoffNote")).toContainText("لربط القضيتين");
  await page.locator("#langFr").click();
  await expect(page.locator("#promptOut")).toContainText(promptLine);
  await expect(page.locator("#lensHandoffNote")).toContainText("lier les deux dossiers");
});

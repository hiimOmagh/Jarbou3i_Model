import { test, expect } from "@playwright/test";
import fs from "node:fs/promises";
import path from "node:path";
import {
  beginLongPersistenceWorkflow,
  clearWorkspaceStorage,
  readFirstWorkspace,
} from "./helpers/browser-persistence.js";

test.describe("Revision history and safe restore IndexedDB persistence", () => {
  test("commits revisions, blocks dirty restore, and appends safe child restore", async ({ page }, testInfo) => {
    const finishLongWorkflow = beginLongPersistenceWorkflow(
      testInfo,
      "revision-history-dirty-localization",
    );
    const analysis = JSON.parse(await fs.readFile(path.join(process.cwd(), "fixtures", "sample-analysis-en.json"), "utf8"));
    await page.goto("./");
    await clearWorkspaceStorage(page);
    await page.reload();

    const result = await page.evaluate(async (payload) => {
      const { createWorkspace } = await import("./src/core/workspace-contract.js");
      const { writeEditorDraft } = await import("./src/core/canonical-editor.js");
      const { createIndexedDbWorkspaceBackend, createWorkspaceRepository } = await import("./src/core/workspace-storage.js");
      const { createResolutionProposal, commitResolution } = await import("./src/core/resolution-transaction.js");
      const { projectRevisionHistory, compareRevisions, prepareRevisionRestore } = await import("./src/core/revision-history.js");

      const backend = createIndexedDbWorkspaceBackend();
      const repo = createWorkspaceRepository({ backend });
      try {
        const ws0 = await createWorkspace({ analysis: payload });
        await repo.create(ws0);

        const edited = structuredClone(payload);
        edited.subject.title = "Committed head before safe restore";
        const draftWs = await writeEditorDraft(ws0, edited);
        await repo.replace(draftWs, { expectedRevision: ws0.repository_revision });

        const proposal = await createResolutionProposal(draftWs, { validate: () => ({ valid: true, errors: [] }) });
        const committedWs = await commitResolution(draftWs, proposal, {
          validate: () => ({ valid: true, errors: [] }),
          reviewer: { reviewer_id: "rev-1", display_name: "Revision Reviewer" },
          rationale: "Approve updated title cleanly.",
          approved: true,
        });
        await repo.replace(committedWs, { expectedRevision: draftWs.repository_revision });

        const current = await repo.get(ws0.workspace_id);
        const history = await projectRevisionHistory(current);
        const diff = await compareRevisions(current, {
          baseRevisionId: history.revisions[0].revision_id,
          targetRevisionId: history.head_revision_id,
        });

        // Dirty draft must block restore.
        const dirtyPayload = structuredClone(edited);
        dirtyPayload.subject.title = "Unsaved dirty draft";
        const dirtyWs = await writeEditorDraft(current, dirtyPayload);
        let dirtyBlocked = false;
        try {
          await prepareRevisionRestore(dirtyWs, {
            sourceRevisionId: history.revisions[0].revision_id,
            validate: () => ({ valid: true, errors: [] }),
          });
        } catch (err) {
          dirtyBlocked = err?.code === "DIRTY_DRAFT_BLOCKS_RESTORE";
        }

        // Clean restore creates an append-only 3rd revision.
        const restorePrep = await prepareRevisionRestore(current, {
          sourceRevisionId: history.revisions[0].revision_id,
          validate: () => ({ valid: true, errors: [] }),
        });
        const restoredWs = await commitResolution(restorePrep.workspace, restorePrep.proposal, {
          validate: () => ({ valid: true, errors: [] }),
          reviewer: { reviewer_id: "rev-1", display_name: "Revision Reviewer" },
          rationale: "Restore original imported framing cleanly.",
          approved: true,
        });
        await repo.replace(restoredWs, { expectedRevision: current.repository_revision });

        return {
          revisionCountBeforeRestore: history.revision_count,
          diffChanges: diff.diff.change_count,
          dirtyBlocked,
          finalRevisionCount: restoredWs.revisions.length,
        };
      } finally {
        repo.close();
      }
    }, analysis);

    expect(result.revisionCountBeforeRestore).toBe(2);
    expect(result.diffChanges).toBeGreaterThanOrEqual(1);
    expect(result.dirtyBlocked).toBe(true);
    expect(result.finalRevisionCount).toBe(3);

    const stored = await readFirstWorkspace(page);
    expect(stored?.revisions).toHaveLength(3);
    await finishLongWorkflow();
  });
});

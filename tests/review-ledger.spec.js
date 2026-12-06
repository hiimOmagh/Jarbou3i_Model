import { test, expect } from "@playwright/test";
import fs from "node:fs/promises";
import path from "node:path";
import {
  beginLongPersistenceWorkflow,
  clearWorkspaceStorage,
  readFirstWorkspace,
} from "./helpers/browser-persistence.js";

test.describe("Operational review ledger browser IndexedDB persistence", () => {
  test("records start, note, completion, staleness, waiver, and persists in IndexedDB", async ({ page }, testInfo) => {
    const finishLongWorkflow = beginLongPersistenceWorkflow(
      testInfo,
      "review-ledger-persistence-staleness",
    );
    const analysis = JSON.parse(await fs.readFile(path.join(process.cwd(), "fixtures", "sample-analysis-en.json"), "utf8"));
    await page.goto("./");
    await clearWorkspaceStorage(page);
    await page.reload();

    const result = await page.evaluate(async (payload) => {
      const { createWorkspace } = await import("./src/core/workspace-contract.js");
      const { writeEditorDraft } = await import("./src/core/canonical-editor.js");
      const { createIndexedDbWorkspaceBackend, createWorkspaceRepository } = await import("./src/core/workspace-storage.js");
      const { appendReviewEvent, projectReviewLedger, verifyReviewLedger, reviewTaskKey } = await import("./src/core/review-ledger.js");

      const backend = createIndexedDbWorkspaceBackend();
      const repo = createWorkspaceRepository({ backend });
      try {
        let ws = await createWorkspace({ analysis: payload });
        await repo.create(ws);

        const task = { id: "T1", phase: "verify", reasonCode: "NEEDS_URL", targetType: "evidence", targetId: "E1", ownerId: "E1", title: "Verify E1" };
        const reviewer = { reviewer_id: "rev-1", display_name: "Release Reviewer" };

        for (const step of [
          { type: "task_started", task, reviewer, rationale: "Begin provenance review." },
          { type: "note_added", task, reviewer, note: "Locator opened cleanly." },
          { type: "task_completed", task, reviewer, rationale: "Primary source verified." },
        ]) {
          const prevRev = ws.repository_revision;
          ws = await appendReviewEvent(ws, step);
          await repo.replace(ws, { expectedRevision: prevRev });
        }

        const reloaded = await repo.get(ws.workspace_id);
        await verifyReviewLedger(reloaded.review_ledger);
        const key = await reviewTaskKey(task);
        const projCompleted = projectReviewLedger(reloaded.review_ledger, { currentDraftChecksum: reloaded.working_draft.payload_checksum });
        const statusBeforeEdit = projCompleted.tasks.get(key)?.status;
        const staleBeforeEdit = projCompleted.tasks.get(key)?.is_stale;

        // Modify working draft -> task becomes stale relative to current draft checksum.
        const updatedAnalysis = structuredClone(payload);
        updatedAnalysis.subject.title = `${updatedAnalysis.subject.title} revised`;
        let wsEdited = await writeEditorDraft(reloaded, updatedAnalysis);
        await repo.replace(wsEdited, { expectedRevision: reloaded.repository_revision });
        const projStale = projectReviewLedger(wsEdited.review_ledger, { currentDraftChecksum: wsEdited.working_draft.payload_checksum });

        // Reopen and waive task safely.
        let prevRev = wsEdited.repository_revision;
        let wsReopened = await appendReviewEvent(wsEdited, { type: "task_reopened", task, reviewer, rationale: "Re-evaluate after edit." });
        await repo.replace(wsReopened, { expectedRevision: prevRev });

        prevRev = wsReopened.repository_revision;
        const wsWaived = await appendReviewEvent(wsReopened, {
          type: "task_waived",
          task,
          reviewer,
          rationale: "Internal background claim only.",
          waiver: { scope: "Internal draft", accepted_risk: "No live link required for internal brief." },
        });
        await repo.replace(wsWaived, { expectedRevision: prevRev });

        const finalWs = await repo.get(ws.workspace_id);
        const projFinal = projectReviewLedger(finalWs.review_ledger, { currentDraftChecksum: finalWs.working_draft.payload_checksum });
        return {
          statusBeforeEdit,
          staleBeforeEdit,
          staleAfterEdit: projStale.tasks.get(key)?.is_stale,
          finalStatus: projFinal.tasks.get(key)?.status,
          eventCount: finalWs.review_ledger.events.length,
        };
      } finally {
        repo.close();
      }
    }, analysis);

    expect(result.statusBeforeEdit).toBe("completed");
    expect(result.staleBeforeEdit).toBe(false);
    expect(result.staleAfterEdit).toBe(true);
    expect(result.finalStatus).toBe("waived");
    expect(result.eventCount).toBe(5);

    const stored = await readFirstWorkspace(page);
    expect(stored?.review_ledger?.events?.length).toBe(5);
    await finishLongWorkflow();
  });
});

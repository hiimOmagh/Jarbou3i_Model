export async function seedCases(page) {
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
        layers: [{ id: "interests", records: [{ id: "I1", title: "Trade", refs: ["E1"] }] }],
        sources: [
          { id: "E1", title: "Shipping report", url: "https://example.org/report" }
        ],
      }, "web");
      reviewed.analysis.evidence[0].status = "verified";
      await workspaces.saveReview(reviewed, true);
      return { draft: draft.workspace.workspace_id, reviewed: reviewed.workspace.workspace_id };
    } finally {
      workspaces.repository.close();
    }
  });
}

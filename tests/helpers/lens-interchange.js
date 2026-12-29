import { expect } from "@playwright/test";

export const TOPIC = "Access to public transit";
export const CONTEXT = "Weekend routes and eligibility";
export const STRATEGIC_FINDING = "Operators prioritize high-ridership routes.";
export const BIOPOLITICAL_FINDING = "Eligibility rules affect who can ride.";

export const phase = (page, step) => page.locator(`#phaseNav [data-phase="${step}"]`);
export const radio = (page, lens) => page.locator(`#lensSeg [data-lens-option="${lens}"]`);

export async function importAnswer(page, answer) {
  await page.locator("#inpAnswer").fill(JSON.stringify(answer));
  await page.locator("#btnRunImport").click();
  await expect(phase(page, 2)).toHaveAttribute("aria-current", "step");
}

export function lensFixture(lens = "strategic") {
  const strategic = lens === "strategic";
  return {
    analysis_id: `transit-${lens}`,
    analysis_lens: lens,
    language: "en",
    subject: { title: TOPIC, context: CONTEXT, thesis: strategic ? STRATEGIC_FINDING : BIOPOLITICAL_FINDING },
    layers: [{
      id: strategic ? "interests" : "mechanisms",
      records: [{ id: "C1", title: strategic ? "Route priorities" : "Rider eligibility", refs: ["E1"] }],
    }],
    sources: [{ id: "E1", title: "Transit report", url: "https://example.org/transit-report" }],
  };
}

# Usage Guide

## Choose the lens before generating a prompt

Use Strategic for interests, actors, instruments, narratives, results, feedback, contradictions, and scenarios.

Use Biopolitics when the question concerns how human capacities, bodies, populations, relations, environments, or systems of meaning become governed, measured, optimized, protected, commercialized, disciplined, excluded, or resisted.

## Explore a saved case through both lenses

1. In **Explore**, select **Run other lens: Biopolitics** or **Run other lens: Strategic**, depending on the open case. The app opens **Ask** with the other lens selected and copies the topic and context.
2. Run the new prompt in your AI assistant and import the reply. Keep the topic title from the prompt so the app can pair the cases.
3. Use the **Strategic** and **Biopolitics** controls to switch between the two saved cases. Open **What the other lens adds** for a short preview. Review and sign off on each case separately.

## Manage saved cases

Open **Cases** from the header. Search by title, context, or case ID, and filter by lens and review status. Select **Open case** to resume a case. To remove it from this device, select **Delete**, then **Confirm delete**.

Select **Export bundle** before moving a case to another browser. Use **Import bundle (.json)** in the destination browser and review its evidence again. A newly imported case retains its history and starts with evidence unverified and sign-off cleared.

## Generate a prompt

1. In **Ask**, enter a specific **Question or topic** and choose **Strategic** or **Biopolitics** under **Analytical model**.
2. Open **More options (context, reply language, sources)** to add a **Timeframe or regional context** and set **AI reply language**. The header language control sets the interface language.
3. Set **Prompt depth** to **Focused (highest 1-pass success)** for one concise claim per station or **Detailed** for up to two.
4. Under **How should the AI handle sources?**, choose **Conceptual draft (no web URLs)**, **Only my supplied sources**, or **Live web search**. To supply sources, select **Add source** and fill in **Source title**, **Source URL**, or **Excerpt** for each. The app includes those entries in the prompt.
5. Select **Copy prompt**, then send it to your AI assistant.

## Import the AI reply

Paste the full answer under **Paste the AI reply here** and select **Import & explore analysis**. You can paste plain JSON, a fenced JSON block, or JSON surrounded by prose. The app can clean up some formatting slips and opens a successful import in **Explore**.

- If you see **Reply was cut off mid-JSON**, select **Copy continue prompt** and send it in the same AI chat. Append the new JSON content at the cut-off point in the original reply, leaving one complete JSON object, then paste it back into the same field and import again.
- If you see **Could not read this reply**, paste the full reply again or select **Load finished example**. If the reply is incomplete or malformed, ask your assistant for one complete JSON object.
- The imported reply can specify its own lens and language. The app uses your selections in **Ask** as defaults when those values are missing.

## Explore the analysis and check sources

Start with **Core finding**, **Who wants what & how**, and **What would change the conclusion**. In **Case file**, choose a station on the map or search the records. Use **Connections** to trace relationships between records.

1. Open **Evidence & notes** to see which claims cite each source. Check the source link and read the cited material against the claim.
2. Use **Verify with link** to save a checked URL and an optional supporting excerpt or locator. Use **Dispute** when the source needs to be challenged, or **Keep as unsourced claim** to keep a claim in the draft without a verified source.
3. If **Fix missing items in 1 AI pass** is available, select it and use **Copy short repair prompt** to ask the AI for source links. Paste the returned JSON under **Paste the AI patch JSON here** and select **Attach proposals for review**. Check any proposed links yourself before using **Verify with link**.
4. If the app flags a broken reference or a claim with no source, correct it in the JSON and import the analysis again. A verified report requires at least one source you have checked and resolution of the remaining checks.

## Sign off and export

Open **Export**. Use **Download full working draft (HTML)** or, for a conceptual analysis, **Download conceptual report (HTML)**. When the case is ready for human sign-off, select **Approve verified report** to enable **Download verified report (HTML)**.

Use **Download canonical JSON** for a schema-valid import or **Download workbench JSON** for a compact analysis. The JSON button is available for signed-off or conceptual analyses. The HTML report follows the analysis language and includes the export JSON. Use **Download workspace bundle** to carry the saved case and its history to another browser.

## Verification

Run the no-browser contract suite:

```bash
npm run test:ci:no-browser
```

Run browser coverage:

```bash
npm run test:browser
```

The suite checks both lenses, v2 and migrated imports, Arabic RTL, English/French LTR, mobile layout, accessibility, and cross-locale exports.

## Analytical caution

Do not infer malicious intent from system effects alone. Distinguish deliberate violence, reckless indifference, structural exposure, administrative failure, and unintended harm. Test public-interest and less critical explanations against political-economy and critical-biopolitical accounts. Verify all facts and sources independently.

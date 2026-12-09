import fs from "node:fs";

const fail = (message) => {
  console.error(`CI script contract check failed: ${message}`);
  process.exit(1);
};
const read = (file) => fs.readFileSync(file, "utf8");
const pkg = JSON.parse(read("package.json"));
const workflow = read(".github/workflows/ci.yml");
const playwright = read("playwright.config.js");
for (const ci of [undefined, "1"]) {
  const previousCI = process.env.CI;
  try {
    if (ci === undefined) delete process.env.CI;
    else process.env.CI = ci;
    const { default: config } = await import(`../playwright.config.js?ci-contract=${ci}`);
    if (config.forbidOnly !== Boolean(ci)) fail("Playwright must forbid focused tests in CI only");
    if (config.use?.trace !== "retain-on-failure") fail("Playwright must retain traces from the first failure");
  } finally {
    if (previousCI === undefined) delete process.env.CI;
    else process.env.CI = previousCI;
  }
}

const noBrowser = pkg.scripts?.["test:ci:no-browser"] || "";
for (const gate of [
  "build:validator",
  "test:case-archive",
  "test:locale:inventory",
  "test:release-evidence:self-test",
  "test:version-authority",
  "test:gate0:kit",
  "test:qa",
  "test:dependencies",
  "test:static",
  "test:html-guard",
  "test:platform",
  "test:platform:services",
  "test:platform:runtime",
  "test:workspace",
  "test:shell",
  "test:shell:navigation",
  "test:results:orientation",
  "test:results:explanation",
  "test:results:inspection",
  "test:relationship:intelligence",
  "test:evidence:intelligence",
  "test:evidence:traceability",
  "test:evidence:review-plan",
  "test:performance",
  "test:bio:v2",
  "test:bio:integrity",
  "test:bio:report",
  "test:bio:sample-honesty",
  "test:schema",
  "test:fixtures",
  "test:parser",
  "test:ai-interchange",
  "test:i18n:bio",
  "test:a11y:static",
  "test:ci:persistence-policy",
  "test:ci:contract",
  "test:hygiene",
]) {
  if (!noBrowser.includes(`npm run ${gate}`)) {
    fail(`test:ci:no-browser is missing ${gate}`);
  }
}
if (pkg.scripts?.["test:release-evidence:self-test"] !== "node tests/release-evidence-check.mjs --self-test") {
  fail("test:release-evidence:self-test must run the release evidence self-test only");
}
if (pkg.scripts?.["build:pages"] !== "node scripts/build-pages-artifact.mjs") {
  fail("build:pages must execute the explicit deployment-artifact builder");
}
if (pkg.scripts?.["test:html-guard"] !== "node tests/html-escape-guard-check.mjs") {
  fail("test:html-guard must execute the HTML escape guard");
}
if (pkg.scripts?.["test:ci:persistence-policy"] !== "node tests/browser-persistence-policy-check.mjs") {
  fail("test:ci:persistence-policy must execute the bounded browser persistence authority");
}
if (pkg.scripts?.["test:gate0:kit"] !== "node tests/gate0-benchmark-kit-check.mjs") {
  fail("test:gate0:kit must execute the human benchmark kit authority");
}
if (pkg.scripts?.["benchmark:gate0"] !== "node scripts/gate0-benchmark.mjs") {
  fail("benchmark:gate0 must execute the benchmark preparation and reporting CLI");
}

const registeredSpecs = new Set(Object.entries(pkg.scripts || {}).filter(([name]) => name.startsWith("test:browser:")).flatMap(([, command]) => command.match(/tests\/[\w./-]+\.spec\.js/g) || []));
for (const file of fs.readdirSync("tests", { recursive: true }).filter((name) => name.endsWith(".spec.js"))) {
  const spec = "tests/" + file.replaceAll("\\", "/");
  if (!registeredSpecs.has(spec)) fail("unregistered browser spec: " + spec);
}

const core = pkg.scripts?.["test:browser:core"] || "";
for (const spec of [
  "tests/smoke.spec.js",
  "tests/mvp-workbench.spec.js",
  "tests/a11y.spec.js",
  "tests/a11y-axe.spec.js",
  "tests/rtl-mobile.spec.js",
  "tests/reflow-audit.spec.js",
  "tests/dialog-inert.spec.js",
  "tests/dialog-entry-focus.spec.js",
  "tests/skip-navigation.spec.js",
  "tests/ui-kernel.spec.js",
  "tests/export-contract.spec.js",
  "tests/import-validation.spec.js",
  "tests/connections-view.spec.js",
  "tests/first-visit-language.spec.js",
  "tests/answer-boundary.spec.js",
  "tests/ai-interchange-reliability.spec.js",
  "tests/review-ledger.spec.js",
  "tests/revision-history.spec.js",
]) {
  if (!core.includes(spec)) fail(`browser core is missing ${spec}`);
}
if (!(pkg.scripts?.["test:ci:no-browser"] || "").includes("npm run test:dossier") || pkg.scripts?.["test:dossier"] !== "node tests/research-dossier-check.mjs") {
  fail("the research dossier check is not part of the no-browser gate");
}
if (pkg.scripts?.["test:browser:reflow"] !== "node scripts/run-playwright.mjs tests/reflow-audit.spec.js") {
  fail("dedicated reflow audit script is missing");
}
const visualAudit = pkg.scripts?.["test:browser:visual-audit"] || "";
for (const token of ["tests/visual-audit-evidence.spec.js", "--project=chromium", "--workers=1", "npm run test:evidence:visual-audit"]) {
  if (!visualAudit.includes(token)) fail(`visual audit script is missing ${token}`);
}
if (pkg.scripts?.["test:browser:audit"] !== "node scripts/run-playwright.mjs tests/mvp-workbench.spec.js tests/reflow-audit.spec.js") {
  fail("dedicated browser audit script is missing");
}
const hosted = pkg.scripts?.["test:browser:hosted"] || "";
for (const token of [
  "tests/hosted-demo-evidence.spec.js",
  "--project=chromium",
  "--project=mobile-chrome",
  "--workers=1",
  "npm run test:evidence:hosted",
]) {
  if (!hosted.includes(token)) fail(`hosted browser script is missing ${token}`);
}
const deployed = pkg.scripts?.["test:browser:deployed"] || "";
for (const token of ["scripts/require-deployed-base-url.mjs", "npm run test:browser:hosted"]) {
  if (!deployed.includes(token)) fail(`deployed browser gate is missing ${token}`);
}
const deployedGuard = fs.readFileSync("scripts/require-deployed-base-url.mjs", "utf8");
for (const token of ["PLAYWRIGHT_BASE_URL", "new URL", "HTTP or HTTPS"]) {
  if (!deployedGuard.includes(token)) fail(`deployed target guard is missing ${token}`);
}
if (pkg.scripts?.test !== "npm run test:ci") {
  fail("default npm test must execute the complete CI contract");
}

for (const token of [
  "PLAYWRIGHT_MANAGED_BASE_URL",
  "command: 'node scripts/static-server.mjs'",
  "PLAYWRIGHT_WORKERS",
  "const DEFAULT_BROWSER_WORKERS = 4;",
  "timeout: 60_000",
  "expect: { timeout: 10_000 }",
  "workers: workerCount",
  "failOnFlakyTests: Boolean(process.env.CI)",
  "const reuseLocalServer = process.env.PLAYWRIGHT_REUSE_SERVER === '1';",
  "reuseExistingServer: reuseLocalServer",
]) {
  if (!playwright.includes(token)) {
    fail(`Playwright resource contract is missing: ${token}`);
  }
}
const managedRunner = read("scripts/run-playwright.mjs");
for (const token of ["availablePort", "PLAYWRIGHT_MANAGED_BASE_URL", "finally", "stopServer(server)", "playwrightCli"]) {
  if (!managedRunner.includes(token)) fail(`managed Playwright runner is missing: ${token}`);
}
for (const script of ["test:browser:core", "test:browser:hosted", "test:browser:visual-audit"]) {
  if (!pkg.scripts?.[script]?.includes("node scripts/run-playwright.mjs")) {
    fail(`${script} must use the managed Playwright runner`);
  }
}
if ((playwright.match(/channel: 'chromium'/g) || []).length !== 2) {
  fail("desktop and mobile Chromium projects must use new headless mode");
}

for (const token of [
  "name: No-browser gates",
  "name: Browser core (${{ matrix.label }})",
  "name: Browser evidence",
  "name: Browser gates",
  "needs: no-browser",
  "fail-fast: false",
  "- label: chromium shard 1 of 4\n            project: chromium\n            shard: \"1/4\"\n            artifact: chromium-1-of-4",
  "- label: chromium shard 2 of 4\n            project: chromium\n            shard: \"2/4\"\n            artifact: chromium-2-of-4",
  "- label: chromium shard 3 of 4\n            project: chromium\n            shard: \"3/4\"\n            artifact: chromium-3-of-4",
  "- label: chromium shard 4 of 4\n            project: chromium\n            shard: \"4/4\"\n            artifact: chromium-4-of-4",
  "- label: firefox shard 1 of 3\n            project: firefox\n            shard: \"1/3\"\n            artifact: firefox-1-of-3",
  "- label: firefox shard 2 of 3\n            project: firefox\n            shard: \"2/3\"\n            artifact: firefox-2-of-3",
  "- label: firefox shard 3 of 3\n            project: firefox\n            shard: \"3/3\"\n            artifact: firefox-3-of-3",
  "- label: webkit shard 1 of 5\n            project: webkit\n            shard: \"1/5\"\n            artifact: webkit-1-of-5",
  "- label: webkit shard 2 of 5\n            project: webkit\n            shard: \"2/5\"\n            artifact: webkit-2-of-5",
  "- label: webkit shard 3 of 5\n            project: webkit\n            shard: \"3/5\"\n            artifact: webkit-3-of-5",
  "- label: webkit shard 4 of 5\n            project: webkit\n            shard: \"4/5\"\n            artifact: webkit-4-of-5",
  "- label: webkit shard 5 of 5\n            project: webkit\n            shard: \"5/5\"\n            artifact: webkit-5-of-5",
  "- label: mobile-chrome shard 1 of 3\n            project: mobile-chrome\n            shard: \"1/3\"\n            artifact: mobile-chrome-1-of-3",
  "- label: mobile-chrome shard 2 of 3\n            project: mobile-chrome\n            shard: \"2/3\"\n            artifact: mobile-chrome-2-of-3",
  "- label: mobile-chrome shard 3 of 3\n            project: mobile-chrome\n            shard: \"3/3\"\n            artifact: mobile-chrome-3-of-3",
  "actions/checkout@v7",
  "actions/setup-node@v7",
  "node-version: 24",
  "cache: npm",
  "npm ci",
  "npm run test:ci:no-browser",
  "npm run lint",
  "options: --user 1001",
  "npm run test:browser:core --",
  "--project=${{ matrix.project }}",
  "--shard=${{ matrix.shard }}",
  "--workers=2",
  "npm run test:browser:hosted",
  "npm run test:browser:visual-audit",
  "HOSTED_DEMO_EVIDENCE_DIR: hosted-demo-evidence",
  "VISUAL_AUDIT_EVIDENCE_DIR: visual-audit-evidence",
  "name: visual-audit-evidence",
  "name: browser-debug-${{ matrix.artifact }}",
  "name: browser-evidence-debug",
  "failure() && hashFiles('test-results/**', 'playwright-report/**') != ''",
  "if: ${{ always() }}",
  "CORE_RESULT: ${{ needs.browser-core.result }}",
  "EVIDENCE_RESULT: ${{ needs.browser-evidence.result }}",
  'test "$CORE_RESULT" = "success"',
  'test "$EVIDENCE_RESULT" = "success"',
  "actions/upload-artifact@v7",
  "permissions:",
  "contents: read",
  "concurrency:",
  "timeout-minutes:",
]) {
  if (!workflow.includes(token)) fail(`workflow is missing: ${token}`);
}
for (const retiredAction of [
  "actions/checkout@v5",
  "actions/checkout@v6",
  "actions/setup-node@v5",
  "actions/setup-node@v6",
  "actions/upload-artifact@v5",
  "actions/upload-artifact@v6",
  "actions/configure-pages@v5",
  "actions/upload-pages-artifact@v4",
  "actions/deploy-pages@v4",
]) {
  if (workflow.includes(retiredAction)) {
    fail(`workflow retains a retired action runtime: ${retiredAction}`);
  }
}
// Cloudflare Pages owns production; CI must not publish a GitHub Pages mirror.
for (const forbidden of [
  /^ {2}deploy-pages:/m,
  /name:\s*Deploy accepted GitHub Pages build/,
  /actions\/(?:configure-pages|upload-pages-artifact|deploy-pages)@/,
  /pages:\s*write/,
  /name:\s*github-pages/,
]) {
  if (forbidden.test(workflow)) fail(`workflow must not deploy GitHub Pages: ${forbidden}`);
}
// Browser jobs run in Playwright's image, whose browsers must match the
// installed Playwright; no job installs browsers from the package mirror.
const playwrightVersion = JSON.parse(read("package-lock.json")).packages["node_modules/@playwright/test"].version;
const images = workflow.match(/image: mcr\.microsoft\.com\/playwright:v[\d.]+-noble/g) || [];
if (images.length !== 2 || images.some((image) => image !== `image: mcr.microsoft.com/playwright:v${playwrightVersion}-noble`)) {
  fail(`browser jobs must run in mcr.microsoft.com/playwright:v${playwrightVersion}-noble (found ${images.join(", ") || "none"})`);
}
if (workflow.includes("playwright install")) fail("workflow must not install browsers; they come with the Playwright image");
if ((workflow.match(/actions\/upload-artifact@v7/g) || []).length !== 4) {
  fail("workflow must use upload-artifact@v7 for exactly four artifact steps");
}
if ((workflow.match(/project: webkit/g) || []).length !== 5) {
  fail("WebKit must be represented by exactly five core shards");
}
if ((workflow.match(/project: chromium/g) || []).length !== 4) {
  fail("desktop Chromium must be represented by exactly four core shards");
}
if ((workflow.match(/project: firefox/g) || []).length !== 3) {
  fail("Firefox must be represented by exactly three core shards");
}
if ((workflow.match(/project: mobile-chrome/g) || []).length !== 3) {
  fail("mobile Chromium must be represented by exactly three core shards");
}
for (const forbidden of [
  "run: npm run test:ci:browser",
  "PLAYWRIGHT_WORKERS: 2",
  "name: browser-debug\n",
  "name: Browser core (${{ matrix.project }})",
  "name: browser-debug-${{ matrix.project }}",
]) {
  if (workflow.includes(forbidden)) {
    fail(`workflow retains the monolithic browser topology: ${forbidden.trim()}`);
  }
}

const absoluteRootNavigation = [];
for (const file of fs.readdirSync("tests").filter((name) => name.endsWith(".spec.js"))) {
  const source = read(`tests/${file}`);
  if (/page\.goto\(\s*["']\/["']\s*\)/.test(source)) absoluteRootNavigation.push(file);
}
if (absoluteRootNavigation.length) {
  fail(`browser specs must preserve a deployed base path: ${absoluteRootNavigation.join(", ")}`);
}
for (const forbidden of ["pnpm", "corepack", "--no-frozen-lockfile"]) {
  if (workflow.includes(forbidden)) {
    fail(`workflow mixes package-manager contracts: ${forbidden}`);
  }
}

// The runner is pinned to one exact version (no range can move it), the
// version the lockfile installs and the CI image carries.
if (pkg.devDependencies?.["@playwright/test"] !== playwrightVersion || !/^\d+\.\d+\.\d+$/.test(playwrightVersion)) {
  fail(`@playwright/test must be pinned to the exact version the lockfile installs (${playwrightVersion})`);
}

console.log("CI script contract check passed.");

import fs from "node:fs";
import { execFileSync } from "node:child_process";
import path from "node:path";

const fail = (message) => {
  console.error(`Static check failed: ${message}`);
  process.exit(1);
};
const read = (file) => fs.readFileSync(file, "utf8");

const index = read("index.html");
const app = read("src/app.js");
const styles = read("src/styles.css");
const mvpStyles = read("src/ui/mvp.css");
const kernelStyles = read("src/ui/kernel.css");
const validator = read("src/biopolitics-schema-validator.js");
const pkg = JSON.parse(read("package.json"));
const lock = JSON.parse(read("package-lock.json"));

for (const [name, entry] of Object.entries(lock.packages || {})) {
  if (!entry?.resolved) continue;
  let resolved;
  try {
    resolved = new URL(entry.resolved);
  } catch {
    fail(`lockfile contains an invalid resolved URL for ${name || "root"}`);
  }
  if (resolved.hostname !== "registry.npmjs.org") {
    fail(`lockfile contains a non-public registry URL for ${name || "root"}`);
  }
}

for (const file of [
  "src/app.js",
  ...["ar", "en", "fr"].map((locale) => `src/locales/${locale}.js`),
  "src/core/mvp-parser.js",
  "src/core/mvp-prompts.js",
  "src/core/mvp-gate.js",
  "src/core/mvp-integrity.js",
  "src/core/mvp-export.js",
  "src/core/resolution-ledger.js",
  "src/core/resolution-transaction.js",
  "src/core/workspace-contract.js",
  "src/features/topic-starters.js",
  "src/features/svg-connections.js",
  "src/features/phase-ask.js",
  "src/features/phase-explore.js",
  "src/features/phase-export.js",
  "src/features/mvp-dialogs.js",
  "src/biopolitics.js",
  "src/biopolitics-integrity.js",
  "src/biopolitics-references.js",
  "src/biopolitics-graph.js",
  "src/biopolitical-report.js",
  "src/reference-ui.js",
  "src/json-parser.js",
  "src/ai-interchange.js",
  "src/core/platform-state.js",
  "src/core/shell-preferences.js",
  "src/core/shell-navigation.js",
  "src/features/application-shell.js",
  "src/core/results-orientation.js",
  "src/core/results-explanation.js",
  "src/core/results-inspection.js",
  "src/core/relationship-intelligence.js",
  "src/core/evidence-intelligence.js",
  "src/core/evidence-traceability.js",
  "src/core/revision-history.js",
  "src/core/persistence.js",
  "src/core/localization.js",
  "src/core/render-regions.js",
  "src/core/provenance.js",
]) {
  try {
    execFileSync(process.execPath, ["--check", file], { stdio: "pipe" });
  } catch (error) {
    fail(`${file}: ${error.stderr?.toString().trim() || error.message}`);
  }
}

const ids = [...index.matchAll(/id="([^"]+)"/g)].map((match) => match[1]);
if (new Set(ids).size !== ids.length) fail("duplicate DOM IDs found");
if (/<style>[\s\S]*<\/style>/.test(index)) fail("inline stylesheet remains");
if (/<script>[\s\S]*<\/script>/.test(index)) fail("inline script remains");
if (index.length > 50_000) fail("index.html must remain a thin shell");
if (!index.includes('<script type="module" src="src/app.js"></script>')) fail("native module entry point is missing");
if (validator.includes("require(")) fail("browser validator contains CommonJS imports");

for (const token of [
  'class="j-skip"',
  'id="phaseBar"',
  'id="phaseNav"',
  'id="langSeg"',
  'id="btnMenu"',
  'id="displayMenu"',
  'id="inspectorDialog"',
  'id="repairDialog"',
  'id="councilDialog"',
  'data-phase="1"',
  'data-phase="2"',
  'data-phase="3"',
  '<link rel="stylesheet" href="src/ui/kernel.css" />',
  '<link rel="stylesheet" href="src/ui/mvp.css" />',
  'rel="preload" as="image" href="assets/jarbou3i-mascot-192.png"',
]) {
  if (!index.includes(token)) fail(`v11 shell markup token missing: ${token}`);
}

for (const token of [
  "createPlatformRuntime",
  "Jarbou3iPlatformDiagnostics",
  "renderPhaseAsk",
  "renderPhaseExplore",
  "renderPhaseExport",
  "createDialogsController",
]) {
  if (!app.includes(token)) fail(`v11 app composition token missing: ${token}`);
}

if (index.includes('property="og:image"')) {
  fail("release shell must not advertise a missing relative social image");
}
if (index.includes('id="assistantSelect"') || app.includes("preferredAssistant")) {
  fail("non-functional assistant selector remains");
}
if (fs.existsSync("Editorial_Intelligence_v2.html") || fs.existsSync("TM_BrainMap.html")) {
  fail("legacy pages remain in the production root");
}
for (const token of ["@media (forced-colors:active)", ":focus,:focus-visible", "color-scheme:light", "HighlightText"]) {
  if (!styles.includes(token)) fail(`visual resilience contract missing: ${token}`);
}
if (!kernelStyles.includes('.j-toast[data-open="false"]')) fail("closed toast contract missing");
if (!mvpStyles.includes('.j-map-line[data-vertical="true"]')) fail("Biopolitics vertical spine style missing");

const staticServer = read("scripts/static-server.mjs");
for (const token of ["const parentPid = process.ppid", "process.kill(parentPid, 0)", 'process.once("SIGTERM", shutdown)']) {
  if (!staticServer.includes(token)) fail(`static server lifecycle contract missing: ${token}`);
}

for (const token of [
  "test:bio:integrity",
  "test:platform",
  "test:platform:services",
  "test:shell",
  "test:provenance",
  "test:bio:graph",
  "test:parser",
  "test:i18n:bio",
  "test:version-authority",
  "test:ci:no-browser",
  "test:browser:core",
  "test:browser:audit",
  "test:browser:reflow",
  "test:browser:visual-audit",
  "test:review-ledger",
  "test:browser:review-ledger",
  "test:evidence:visual-audit",
]) {
  if (!pkg.scripts?.[token]) fail(`package script missing: ${token}`);
}

// index.html preloads every module src/app.js imports at start, and only those.
{
  const startModules = new Set();
  const walk = (file) => {
    if (startModules.has(file)) return;
    startModules.add(file);
    for (const [, specifier] of read(file).matchAll(/^\s*import\s+(?:[^"']*?from\s+)?["'](\.[^"']+)["']/gm)) {
      walk(path.posix.join(path.posix.dirname(file), specifier));
    }
  };
  walk("src/app.js");
  startModules.delete("src/app.js");
  const preloaded = [...index.matchAll(/<link rel="modulepreload" href="([^"]+)"/g)].map(([, href]) => href);
  const missing = [...startModules].filter((file) => !preloaded.includes(file));
  const extra = preloaded.filter((file) => !startModules.has(file));
  if (missing.length) fail(`index.html does not preload ${missing.join(", ")}`);
  if (extra.length || preloaded.length !== startModules.size) {
    fail(`index.html preloads what the app does not import at start: ${extra.join(", ") || "a module twice"}`);
  }
}

console.log("Static checks passed.");

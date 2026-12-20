import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { buildSync } from "esbuild";

const root = process.cwd();
let releaseSha = (process.env.GITHUB_SHA || process.env.CF_PAGES_COMMIT_SHA || "").trim();
if (!releaseSha) releaseSha = execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim();
releaseSha = releaseSha.toLowerCase();
if (!/^[a-f0-9]{40}$/.test(releaseSha)) throw new Error("Release SHA must contain exactly 40 hex characters");
const output = path.join(root, "build", "pages");
const files = [
  "index.html",
  "manifest.webmanifest",
  ".nojekyll",
  "_headers",
  "assets/apple-touch-icon.png",
  "assets/favicon-32.png",
  "assets/jarbou3i-mascot-192.png",
  "assets/jarbou3i-mascot-512.png",
];
const directories = ["src", "assets/fonts"];

fs.rmSync(output, { recursive: true, force: true });
fs.mkdirSync(output, { recursive: true });

for (const file of files) {
  const source = path.join(root, file);
  if (!fs.existsSync(source)) {
    throw new Error(`Deployment source is missing: ${file}`);
  }
  const destination = path.join(output, file);
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  fs.copyFileSync(source, destination);
}

for (const directory of directories) {
  const source = path.join(root, directory);
  if (!fs.existsSync(source)) {
    throw new Error(`Deployment source directory is missing: ${directory}`);
  }
  fs.cpSync(source, path.join(output, directory), { recursive: true });
}

const appScriptPaths = fs.globSync("src/**/*.js", { cwd: output })
  .map((file) => `/${file.split(path.sep).join("/")}`);
buildSync({
  entryPoints: [fileURLToPath(new URL("./browser-error-reporting.mjs", import.meta.url))],
  outfile: path.join(output, "browser-error-reporting.js"),
  bundle: true,
  minify: true,
  define: { PAGES_APP_SCRIPT_PATHS: JSON.stringify(appScriptPaths) },
});
const artifactIndex = path.join(output, "index.html");
const appScript = '<script type="module" src="src/app.js"></script>';
const html = fs.readFileSync(artifactIndex, "utf8");
if (!html.includes(appScript)) throw new Error("Pages app script tag is missing");
fs.writeFileSync(artifactIndex, html.replace(appScript,
  `<script type="module" src="/browser-error-reporting.js"></script>\n${appScript}`));

// Append only to the curated artifact; the tracked policy remains byte-for-byte unchanged.
const artifactHeaders = path.join(output, "_headers");
const policy = fs.readFileSync(artifactHeaders, "utf8");
fs.appendFileSync(artifactHeaders, `${policy.endsWith("\n") ? "" : "\n"}  X-Release-SHA: ${releaseSha}\n`);

const forbidden = [".git", ".github", "docs", "node_modules", "tests"];
for (const name of forbidden) {
  if (fs.existsSync(path.join(output, name))) {
    throw new Error(`Forbidden deployment path was copied: ${name}`);
  }
}

console.log(`Pages artifact built at ${path.relative(root, output)}`);

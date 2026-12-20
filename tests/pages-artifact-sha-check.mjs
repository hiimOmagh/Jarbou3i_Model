import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync, spawnSync } from "node:child_process";

const fixture = fs.mkdtempSync(path.join(os.tmpdir(), "pages-sha-"));
const builder = fileURLToPath(new URL("../scripts/build-pages-artifact.mjs", import.meta.url));
const headers = fs.readFileSync(new URL("../_headers", import.meta.url), "utf8");
try {
  for (const name of ["index.html", "manifest.webmanifest", ".nojekyll", "assets/apple-touch-icon.png", "assets/favicon-32.png", "assets/jarbou3i-mascot-192.png", "assets/jarbou3i-mascot-512.png", "assets/vendor/browser-error-reporting.js", "assets/vendor/sentry-LICENSE.txt"]) {
    fs.mkdirSync(path.dirname(path.join(fixture, name)), { recursive: true });
    fs.writeFileSync(path.join(fixture, name), "fixture");
  }
  fs.mkdirSync(path.join(fixture, "src"));
  fs.writeFileSync(path.join(fixture, "index.html"), '<script type="module" src="src/app.js"></script>');
  fs.writeFileSync(path.join(fixture, "src/app.js"), "");
  fs.mkdirSync(path.join(fixture, "assets/fonts"));
  fs.writeFileSync(path.join(fixture, "_headers"), headers);
  const git = (args) => execFileSync("git", args, { cwd: fixture, encoding: "utf8" }).trim();
  git(["init", "--quiet"]);
  git(["add", "."]);
  git(["-c", "user.name=Offline test", "-c", "user.email=offline@example.invalid", "commit", "--quiet", "-m", "fixture"]);
  const head = git(["rev-parse", "HEAD"]);
  const run = (sha) => spawnSync(process.execPath, [builder], { cwd: fixture, env: { ...process.env, GITHUB_SHA: sha }, encoding: "utf8" });
  for (const [label, envSha, expected] of [["normalized GITHUB_SHA", "A".repeat(40), "a".repeat(40)], ["GITHUB_SHA", "a".repeat(40), "a".repeat(40)], ["git fallback", "", head]]) {
    const result = run(envSha);
    assert.equal(result.status, 0, result.stderr);
    const built = fs.readFileSync(path.join(fixture, "build/pages/_headers"), "utf8");
    assert.match(built, new RegExp(`^  X-Release-SHA: ${expected}$`, "m"));
    assert.equal(built.replace(/^  X-Release-SHA: [a-f0-9]{40}\r?\n?/m, ""), headers.endsWith("\n") ? headers : `${headers}\n`);
    assert.equal(fs.readFileSync(path.join(fixture, "_headers"), "utf8"), headers);
    assert.match(fs.readFileSync(path.join(fixture, "build/pages/index.html"), "utf8"), /browser-error-reporting\.js/);
    assert.doesNotMatch(fs.readFileSync(path.join(fixture, "index.html"), "utf8"), /browser-error-reporting\.js/);
    assert.match(fs.readFileSync(path.join(fixture, "build/pages/browser-error-reporting.js"), "utf8"), /\/src\/app\.js/);
    console.log(`PASS artifact ${label}, original CSP and tracked headers unchanged`);
  }
  for (const invalid of ["a".repeat(7), "a".repeat(39), "a".repeat(64), "g".repeat(40)]) {
    const result = run(invalid);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /40.*hex/);
    console.log(`PASS artifact invalid SHA ${invalid.length}`);
  }
  // Without either identity source, the builder must stop before publishing.
  fs.renameSync(path.join(fixture, ".git"), path.join(fixture, "git-fixture-disabled"));
  assert.equal(run("").status, 1);
  console.log("PASS artifact no SHA source fails closed");
} finally {
  fs.rmSync(fixture, { recursive: true, force: true });
}
console.log("Pages artifact SHA checks passed.");

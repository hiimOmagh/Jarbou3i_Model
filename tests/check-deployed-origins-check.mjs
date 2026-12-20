import assert from "node:assert/strict";
import http from "node:http";
import { once } from "node:events";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { execFile, execFileSync, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { checkDeployedOrigins, readExpectedHeaders } from "../scripts/check-deployed-origins.mjs";

const origin = "https://jarbou3i-model.pages.dev/";
const root = fileURLToPath(new URL("../", import.meta.url));
const sha = execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim();
const version = JSON.parse(fs.readFileSync(new URL("../package.json", import.meta.url))).version;
const connect = "connect-src https://o4512425454206976.ingest.de.sentry.io/api/4512458523869264/envelope/";
const policy = `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; ${connect}; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'; manifest-src 'self'`;
let scenario = {};
const server = http.createServer((_req, res) => {
  if (scenario.hang) { setTimeout(() => res.end("late"), 250); return; }
  const headers = {
    "Content-Security-Policy": policy,
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "no-referrer",
    "X-Release-SHA": sha,
    ...scenario.headers,
  };
  for (const [name, value] of Object.entries(headers)) {
    if (value !== null) res.setHeader(name, value);
  }
  res.writeHead(scenario.status ?? 200);
  if (scenario.hangBody) { res.flushHeaders(); setTimeout(() => res.end("late"), 250); return; }
  if (scenario.large) { res.end("x".repeat(2 * 1024 * 1024 + 1)); return; }
  res.end(`<html><meta name="app-version" content="${scenario.version ?? version}"></html>`);
});
server.listen(0, "127.0.0.1");
await once(server, "listening");
const localUrl = `http://127.0.0.1:${server.address().port}/`;
// Every fetch is rewritten to loopback; no DNS or external connections occur.
const fetchImpl = (_url, options) => fetch(localUrl, options);
const cases = [
  ["good", {}, null],
  ["missing CSP", { headers: { "Content-Security-Policy": null } }, /CSP missing/],
  ["network allowed", { headers: { "Content-Security-Policy": policy.replace(connect, "connect-src *") } }, /CSP mismatch/],
  ["wrong SHA", { headers: { "X-Release-SHA": "b".repeat(40) } }, /release SHA mismatch/],
  ["missing SHA", { headers: { "X-Release-SHA": null } }, /release SHA mismatch/],
  ["wrong version", { version: "0.0.0" }, /version mismatch/],
  ["framing allowed", { headers: { "Content-Security-Policy": policy.replace("frame-ancestors 'none'", "frame-ancestors *") } }, /framing policy/],
  ["XFO allows framing", { headers: { "X-Frame-Options": "SAMEORIGIN" } }, /X-Frame-Options/],
  ["missing XFO", { headers: { "X-Frame-Options": null } }, /X-Frame-Options/],
  ["missing referrer", { headers: { "Referrer-Policy": null } }, /Referrer-Policy/],
  ["unsafe referrer", { headers: { "Referrer-Policy": "unsafe-url" } }, /Referrer-Policy/],
  ["HTTP failure", { status: 503 }, /HTTP 503/],
  ["redirect", { status: 302, headers: { Location: localUrl } }, /HTTP 302/],
];
try {
  for (const [name, fixture, error] of cases) {
    scenario = fixture;
    const run = () => checkDeployedOrigins({ expectSha: sha, fetchImpl });
    if (error) await assert.rejects(run, error, name);
    else assert.equal((await run()).length, 1);
    console.log(`PASS ${name}`);
  }
  scenario = { headers: { "Content-Security-Policy": policy.split("; ").reverse().join("; ") + ";" } };
  assert.equal((await checkDeployedOrigins({ expectSha: sha, fetchImpl })).length, 1);
  console.log("PASS equivalent CSP formatting");
  await assert.rejects(() => checkDeployedOrigins({ expectSha: sha, origins: ["https://hiimomagh.github.io/Jarbou3i_Model/"], fetchImpl }), /unsupported origin/);
  console.log("PASS non-supported origin");
  await assert.rejects(() => checkDeployedOrigins({ expectSha: sha, fetchImpl: async () => { throw new Error("offline"); } }), /offline/);
  console.log("PASS unreachable origin");
  await assert.rejects(() => checkDeployedOrigins({ expectSha: "", fetchImpl }), /expect-sha/);
  console.log("PASS missing expected SHA");
  for (const invalid of ["a".repeat(7), "a".repeat(39), "a".repeat(64), "g".repeat(40)]) {
    await assert.rejects(() => checkDeployedOrigins({ expectSha: invalid, fetchImpl }), /expect-sha/);
    console.log(`PASS invalid SHA ${invalid.length}`);
  }
  scenario = { hang: true };
  await assert.rejects(() => checkDeployedOrigins({ expectSha: sha, fetchImpl, timeoutMs: 50 }), /timeout|aborted/i);
  console.log("PASS hanging response timeout");
  scenario = { hangBody: true };
  await assert.rejects(() => checkDeployedOrigins({ expectSha: sha, fetchImpl, timeoutMs: 50 }), /timeout|aborted/i);
  console.log("PASS hanging body timeout");
  scenario = { large: true };
  await assert.rejects(() => checkDeployedOrigins({ expectSha: sha, fetchImpl }), /2 MiB/);
  console.log("PASS body size cap");
  scenario = {};
  const repository = fs.mkdtempSync(path.join(os.tmpdir(), "origin-policy-"));
  try {
    const git = (args) => execFileSync("git", args, { cwd: repository, encoding: "utf8" }).trim();
    const changedPolicy = policy.replace(connect, "connect-src 'self'");
    const historicalHeaders = `/*\n  Content-Security-Policy: ${changedPolicy}\n  X-Frame-Options: DENY\n  Referrer-Policy: no-referrer\n`;
    fs.writeFileSync(path.join(repository, "_headers"), historicalHeaders);
    git(["init", "--quiet"]); git(["add", "."]);
    git(["-c", "user.name=Offline test", "-c", "user.email=offline@example.invalid", "commit", "--quiet", "-m", "historical policy"]);
    const historicalSha = git(["rev-parse", "HEAD"]);
    fs.writeFileSync(path.join(repository, "_headers"), historicalHeaders.replace(changedPolicy, policy));
    git(["add", "_headers"]);
    git(["-c", "user.name=Offline test", "-c", "user.email=offline@example.invalid", "commit", "--quiet", "-m", "newer policy"]);
    fs.appendFileSync(path.join(repository, "_headers"), "\n# dirty working tree\n");
    scenario = { headers: { "X-Release-SHA": historicalSha } };
    await assert.rejects(() => checkDeployedOrigins({ expectSha: historicalSha, repositoryRoot: repository, fetchImpl }), /CSP mismatch/);
    scenario.headers["Content-Security-Policy"] = changedPolicy;
    assert.equal((await checkDeployedOrigins({ expectSha: historicalSha, repositoryRoot: repository, fetchImpl })).length, 1);
    console.log("PASS expected commit policy wins over HEAD and working tree");
    await assert.rejects(() => checkDeployedOrigins({ expectSha: "f".repeat(40), repositoryRoot: repository, fetchImpl }), /cannot read.*_headers/);
    console.log("PASS unavailable commit policy fails closed");
    const failingShow = (head, status) => (args) => {
      if (args[0] === "show") throw new Error("unavailable");
      if (args[0] === "rev-parse") return head;
      if (args[0] === "status") return status;
      throw new Error(`Unexpected git call: ${args}`);
    };
    assert.equal(readExpectedHeaders(historicalSha, { repositoryRoot: repository, gitImpl: failingShow(historicalSha, "") }), fs.readFileSync(path.join(repository, "_headers"), "utf8"));
    console.log("PASS clean HEAD policy fallback");
    for (const [label, head, status] of [["dirty tree", historicalSha, " M _headers"], ["non-HEAD", "e".repeat(40), ""]]) {
      assert.throws(() => readExpectedHeaders(historicalSha, { repositoryRoot: repository, gitImpl: failingShow(head, status) }), /cannot read.*_headers/);
      console.log(`PASS policy fallback rejects ${label}`);
    }
  } finally { fs.rmSync(repository, { recursive: true, force: true }); }
  scenario = {};
  const cliPath = fileURLToPath(new URL("../scripts/check-deployed-origins.mjs", import.meta.url));
  const loader = `globalThis.fetch = ((fetch) => (_url, options) => fetch(${JSON.stringify(localUrl)}, options))(globalThis.fetch);`;
  const runCli = (args, env) => promisify(execFile)(process.execPath, ["--import", `data:text/javascript,${encodeURIComponent(loader)}`, cliPath, ...args], { env: { ...process.env, ...env } });
  for (const [label, args, env] of [
    ["env SHA", [], { EXPECT_SHA: sha }],
    ["HEAD SHA", [], { EXPECT_SHA: "" }],
    ["normalized SHA", ["--expect-sha", sha.toUpperCase()], { EXPECT_SHA: "" }],
    ["flag precedence", ["--expect-sha", sha], { EXPECT_SHA: "invalid" }],
  ]) {
    const { stdout } = await runCli(args, env);
    assert.match(stdout, /PASS.*self-reported/);
    assert.match(stdout, new RegExp(sha));
    console.log(`PASS CLI ${label}`);
  }
  await assert.rejects(() => runCli([], { EXPECT_SHA: "invalid" }), /expect-sha/);
  console.log("PASS CLI invalid env fails closed");
  await assert.rejects(() => runCli([], { EXPECT_SHA: "e".repeat(40) }), /cannot read e{40}:_headers/);
  console.log("PASS CLI env takes precedence over HEAD");
  const noGit = fs.mkdtempSync(path.join(os.tmpdir(), "origin-no-git-"));
  try {
    fs.mkdirSync(path.join(noGit, "scripts"));
    for (const name of ["scripts/check-deployed-origins.mjs", "scripts/supported-origins.json", "package.json"]) fs.copyFileSync(path.join(root, name), path.join(noGit, name));
    const result = spawnSync(process.execPath, [path.join(noGit, "scripts/check-deployed-origins.mjs")], { env: { ...process.env, EXPECT_SHA: "" }, encoding: "utf8" });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /EXPECT_SHA and git HEAD unavailable/);
    console.log("PASS CLI no SHA sources fails closed");
  } finally { fs.rmSync(noGit, { recursive: true, force: true }); }
  const help = spawnSync(process.execPath, [cliPath, "--help"], { encoding: "utf8" });
  assert.equal(help.status, 0);
  assert.match(help.stdout, /self-reported/);
  assert.match(help.stdout, /Cloudflare.*separately/);
  console.log("PASS help identity caveat");
} finally {
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
}
console.log("Deployed origin checks passed (loopback only).");

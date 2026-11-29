import assert from "node:assert/strict";
import http from "node:http";
import { once } from "node:events";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { checkDeployedOrigins } from "../scripts/check-deployed-origins.mjs";

const origin = "https://jarbou3i-model.pages.dev/";
const sha = "a".repeat(40);
const policy = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'none'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'; manifest-src 'self'";
let scenario = {};
const server = http.createServer((_req, res) => {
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
  res.end(`<html><meta name="app-version" content="${scenario.version ?? "2.1.0-alpha.58"}"></html>`);
});
server.listen(0, "127.0.0.1");
await once(server, "listening");
const localUrl = `http://127.0.0.1:${server.address().port}/`;
// Every fetch is rewritten to loopback; no DNS or external connections occur.
const fetchImpl = (_url, options) => fetch(localUrl, options);
const cases = [
  ["good", {}, null],
  ["missing CSP", { headers: { "Content-Security-Policy": null } }, /CSP missing/],
  ["network allowed", { headers: { "Content-Security-Policy": policy.replace("connect-src 'none'", "connect-src *") } }, /CSP mismatch/],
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
  const cli = spawnSync(process.execPath, [fileURLToPath(new URL("../scripts/check-deployed-origins.mjs", import.meta.url))], { encoding: "utf8" });
  assert.equal(cli.status, 1);
  assert.match(cli.stderr, /expect-sha/);
  console.log("PASS CLI fails closed without SHA (no fetch)");
} finally {
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
}
console.log("Deployed origin checks passed (18 cases; loopback only).");

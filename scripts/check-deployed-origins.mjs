import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const read = (relative) => fs.readFileSync(new URL(relative, import.meta.url), "utf8");
const config = JSON.parse(read("./supported-origins.json"));
const productVersion = JSON.parse(read("../package.json")).version;
const root = fileURLToPath(new URL("../", import.meta.url));
const gitAt = (repositoryRoot) => (args) => execFileSync("git", args, { cwd: repositoryRoot, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();

function normalizeSha(value) {
  const sha = String(value ?? "").trim().toLowerCase();
  if (!/^[a-f0-9]{40}$/.test(sha)) throw new Error("--expect-sha requires a full 40-character hex commit SHA");
  return sha;
}

export function readExpectedHeaders(sha, { repositoryRoot = root, gitImpl = gitAt(repositoryRoot) } = {}) {
  sha = normalizeSha(sha);
  try { return gitImpl(["show", `${sha}:_headers`]); }
  catch {
    try {
      const head = gitImpl(["rev-parse", "HEAD"]).trim().toLowerCase();
      const status = gitImpl(["status", "--porcelain", "--untracked-files=normal"]).trim();
      if (sha === head && status === "") return fs.readFileSync(path.join(repositoryRoot, "_headers"), "utf8");
    } catch { /* Fail closed below when git identity or status is unavailable. */ }
    throw new Error(`cannot read ${sha}:_headers; fallback requires matching HEAD and a clean tree`);
  }
}

async function readLimitedBody(response) {
  const reader = response.body?.getReader();
  if (!reader) return "";
  let size = 0;
  const chunks = [];
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 2 * 1024 * 1024) throw new Error("response body exceeds 2 MiB");
      chunks.push(Buffer.from(value));
    }
    return Buffer.concat(chunks).toString("utf8");
  } finally { await reader.cancel(); reader.releaseLock(); }
}

function directives(policy) {
  const result = new Map();
  for (const directive of policy.split(";").map((part) => part.trim()).filter(Boolean)) {
    const [name, ...values] = directive.split(/\s+/);
    if (result.has(name.toLowerCase())) throw new Error("duplicate CSP directive");
    result.set(name.toLowerCase(), values.sort().join(" "));
  }
  return result;
}

function canonicalPolicy(policy) {
  return JSON.stringify([...directives(policy)].sort(([a], [b]) => a.localeCompare(b)));
}

function metaContent(html, name) {
  const matches = [];
  for (const tag of html.matchAll(/<meta\s+[^>]*>/gi)) {
    const attributes = new Map([...tag[0].matchAll(/([\w-]+)\s*=\s*(["'])(.*?)\2/g)]
      .map((match) => [match[1].toLowerCase(), match[3]]));
    if (attributes.get("name") === name) matches.push(attributes.get("content"));
  }
  return matches.length === 1 ? matches[0] : null;
}

/** Fetch injection keeps offline tests on loopback without weakening the production allowlist.
 * Deployment must expose the full commit SHA in X-Release-SHA. Version comes from
 * the existing app-version meta tag. Missing identity is deliberately a failure.
 */
export async function checkDeployedOrigins({ expectSha, origins = config.supportedOrigins, fetchImpl = globalThis.fetch, timeoutMs = 15_000, repositoryRoot = root } = {}) {
  expectSha = normalizeSha(expectSha);
  if (!Number.isInteger(timeoutMs) || timeoutMs < 1) throw new Error("timeoutMs must be a positive integer");
  const shippedHeaders = new Map([...readExpectedHeaders(expectSha, { repositoryRoot }).matchAll(/^\s+([\w-]+):\s*(.+)$/gm)]
    .map((match) => [match[1].toLowerCase(), match[2].trim()]));
  if (!Array.isArray(origins) || origins.length === 0) throw new Error("supported origins must not be empty");
  for (const origin of origins) {
    if (!config.supportedOrigins.includes(origin)) throw new Error(`unsupported origin: ${origin}`);
    const url = new URL(origin);
    if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash) throw new Error(`invalid supported origin: ${origin}`);
  }
  if (!config.supportedOrigins.includes(config.applicationOrigin)) throw new Error("application origin must be supported");
  const expectedCsp = shippedHeaders.get("content-security-policy");
  if (!expectedCsp) throw new Error("repository CSP missing from _headers");
  const results = [];
  const failures = [];
  for (const origin of origins) {
    try {
      const response = await fetchImpl(origin, { redirect: "manual", cache: "no-store", signal: AbortSignal.timeout(timeoutMs) });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const errors = [];
      const csp = response.headers.get("content-security-policy");
      if (!csp) errors.push("CSP missing");
      else {
        if (canonicalPolicy(csp) !== canonicalPolicy(expectedCsp)) errors.push("CSP mismatch with _headers (including network controls)");
        if (directives(csp).get("frame-ancestors") !== "'none'") errors.push("framing policy must use frame-ancestors 'none'");
      }
      if (response.headers.get("x-frame-options")?.trim().toUpperCase() !== shippedHeaders.get("x-frame-options")) errors.push("X-Frame-Options mismatch or missing");
      if (response.headers.get("referrer-policy")?.trim() !== shippedHeaders.get("referrer-policy")) errors.push("Referrer-Policy mismatch or missing");
      if (response.headers.get("x-release-sha")?.toLowerCase() !== expectSha.toLowerCase()) errors.push("release SHA mismatch or missing X-Release-SHA");
      const html = await readLimitedBody(response);
      if (metaContent(html, "app-version") !== productVersion) errors.push(`version mismatch: expected ${productVersion}`);
      if (errors.length) throw new Error(errors.join("; "));
      results.push({ origin, sha: expectSha, version: productVersion });
    } catch (error) {
      failures.push(`${origin}: ${error.message}`);
    }
  }
  if (failures.length) throw new Error(failures.join("\n"));
  return results;
}

async function main(args) {
  if (args.length === 1 && args[0] === "--help") {
    console.log(`Usage: node scripts/check-deployed-origins.mjs [--expect-sha <full-commit-sha>]
SHA precedence: --expect-sha, EXPECT_SHA, then git rev-parse HEAD. Requires 40 hex characters.
Checks every configured origin against _headers from that commit and package.json version.
X-Release-SHA is self-reported by the site; confirm identity in Cloudflare separately
per docs/operations/deployment.md. Requires X-Release-SHA response header and app-version HTML meta tag; fails closed if absent.
Requests time out after 15 seconds; redirects are rejected. No deployment changes are made.`);
    return;
  }
  if (args.length !== 0 && (args.length !== 2 || args[0] !== "--expect-sha")) throw new Error("Usage: --expect-sha <full-commit-sha> (or --help)");
  let candidate = args[1] ?? process.env.EXPECT_SHA?.trim();
  if (!candidate) {
    try { candidate = gitAt(root)(["rev-parse", "HEAD"]); }
    catch { throw new Error("--expect-sha required: EXPECT_SHA and git HEAD unavailable"); }
  }
  const expectSha = normalizeSha(candidate);
  for (const result of await checkDeployedOrigins({ expectSha })) console.log(`PASS ${result.origin} self-reported SHA ${result.sha} version ${result.version}; CSP, framing, referrer verified; confirm identity in Cloudflare separately (docs/operations/deployment.md)`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch((error) => { console.error(error.message); process.exitCode = 1; });
}

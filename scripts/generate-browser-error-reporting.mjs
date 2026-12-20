import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildSync } from "esbuild";

const require = createRequire(import.meta.url);
const sentry = path.dirname(require.resolve("@sentry/browser/package.json"));
const vendor = fileURLToPath(new URL("../assets/vendor/", import.meta.url));
const [{ contents }] = buildSync({
  entryPoints: [fileURLToPath(new URL("./browser-error-reporting.mjs", import.meta.url))],
  bundle: true,
  minify: true,
  format: "esm",
  write: false,
}).outputFiles;
const outputs = [
  ["browser-error-reporting.js", contents],
  ["sentry-LICENSE.txt", fs.readFileSync(path.join(sentry, "LICENSE"))],
];
for (const [name, content] of outputs) {
  const file = path.join(vendor, name);
  if (process.argv.includes("--check")) {
    if (!fs.readFileSync(file).equals(content)) throw new Error(`Regenerate ${name} with npm run build:error-reporting`);
  } else {
    fs.mkdirSync(vendor, { recursive: true });
    fs.writeFileSync(file, content);
  }
}

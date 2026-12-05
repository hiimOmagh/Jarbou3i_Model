import fs from "node:fs";
import path from "node:path";
import "../src/biopolitics-sample-i18n.js";
import { biopolitics } from "../src/biopolitics.js";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
for (const language of ["en", "fr", "ar"]) {
  const fixture = biopolitics.sample(language, "research");
  const target = path.join(
    root,
    "fixtures",
    `sample-analysis-bio-${language}.json`,
  );
  fs.writeFileSync(target, `${JSON.stringify(fixture, null, 2)}\n`, "utf8");
  console.log(`Generated ${path.relative(root, target)}`);
}

import js from "@eslint/js";
import globals from "globals";

export default [
  {
    ignores: [
      "src/*-schema-validator.js",
      "**/node_modules/",
      "**/build/",
      "**/playwright-report/",
      "**/test-results*/",
      "**/prototypes/",
      "**/attempt-results/",
      "**/*-local/",
    ],
  },
  {
    ...js.configs.recommended,
    files: ["eslint.config.js", "src/**/*.js", "scripts/**/*.{js,mjs}", "tests/**/*.mjs"],
    rules: {
      ...js.configs.recommended.rules,
      "no-unused-vars": ["error", { args: "none", caughtErrors: "none", ignoreRestSiblings: true }],
      "no-empty": ["error", { allowEmptyCatch: true }],
      // Parsers and localized literals intentionally contain Unicode whitespace.
      "no-irregular-whitespace": ["error", { skipRegExps: true, skipTemplates: true }],
    },
  },
  {
    files: ["src/**/*.js"],
    languageOptions: { globals: globals.browser },
  },
  {
    files: ["eslint.config.js", "scripts/**/*.{js,mjs}", "tests/**/*.mjs"],
    languageOptions: { globals: globals.nodeBuiltin },
  },
  {
    // Playwright serializes callbacks in these Node scripts into a browser.
    files: ["scripts/ai-corpus.mjs", "scripts/performance-baseline.mjs"],
    languageOptions: {
      globals: { document: "readonly", window: "readonly", requestAnimationFrame: "readonly" },
    },
  },
  {
    files: ["scripts/release/runner.mjs"],
    // Lock cleanup deliberately surfaces failures other than ENOENT.
    rules: { "no-unsafe-finally": "warn" },
  },
];

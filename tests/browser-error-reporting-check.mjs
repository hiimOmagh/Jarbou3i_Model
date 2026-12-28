import assert from "node:assert/strict";
import { dropBreadcrumb, scrubError } from "../scripts/browser-error-reporting.mjs";

const origin = "https://jarbou3i-model.pages.dev";
const appPaths = new Set(["/src/app.js"]);
const sensitive = "pasted text, private topic, and api-key-secret";
const appFrame = {
  filename: `${origin}/src/app.js?token=${sensitive}#${sensitive}`,
  lineno: 42, colno: 7, function: sensitive, vars: { key: sensitive },
};
const event = {
  event_id: "a".repeat(32),
  timestamp: 123,
  exception: {
    values: [{
      type: sensitive, value: sensitive, mechanism: { data: { input: sensitive } },
      stacktrace: {
        frames: [
          appFrame,
          { ...appFrame, filename: `${origin}/src/${sensitive}.js` },
          { ...appFrame, filename: "https://unrelated.example/src/app.js" },
        ],
      },
    }],
  },
  message: sensitive, user: { email: sensitive },
  request: { url: `${origin}/?${sensitive}#${sensitive}`, data: sensitive },
  extra: { input: sensitive }, contexts: { app: { input: sensitive } },
  breadcrumbs: [{ category: "ui.input", message: sensitive, data: { value: sensitive } }],
};
assert.deepEqual(scrubError(event, appPaths), {
  event_id: event.event_id, timestamp: 123, platform: "javascript",
  level: "error", environment: "production",
  exception: {
    values: [{
      type: "Error",
      stacktrace: { frames: [{ filename: `${origin}/src/app.js`, lineno: 42, colno: 7, in_app: true }] },
    }],
  },
});
assert.equal(scrubError({ ...event, type: "transaction" }, appPaths), null);
assert.equal(scrubError(event, new Set()), null);
assert.equal(dropBreadcrumb(event.breadcrumbs[0]), null);
console.log("Browser error reporting scrub check passed.");

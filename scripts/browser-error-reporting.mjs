import { globalHandlersIntegration, init, makeFetchTransport } from "@sentry/browser";

const origin = "https://jarbou3i-model.pages.dev";
const errorTypes = new Set([
  "Error", "TypeError", "ReferenceError", "RangeError", "SyntaxError", "URIError",
]);

export function scrubError(event, appPaths) {
  if (event.type !== undefined || !/^[a-f0-9]{32}$/.test(event.event_id ?? "")) return null;

  const exceptions = [];
  for (const exception of event.exception?.values ?? []) {
    const frames = [];
    for (const frame of exception.stacktrace?.frames ?? []) {
      if (typeof frame.filename !== "string" || !frame.filename.startsWith(`${origin}/`)) continue;
      const path = frame.filename.slice(origin.length).split(/[?#]/, 1)[0];
      if (!appPaths.has(path) || !Number.isSafeInteger(frame.lineno) || frame.lineno < 1) continue;
      const cleaned = { filename: `${origin}${path}`, lineno: frame.lineno, in_app: true };
      if (Number.isSafeInteger(frame.colno) && frame.colno >= 0) cleaned.colno = frame.colno;
      frames.push(cleaned);
    }
    if (frames.length) {
      exceptions.push({
        type: errorTypes.has(exception.type) ? exception.type : "Error",
        stacktrace: { frames },
      });
    }
  }
  if (!exceptions.length) return null;

  return {
    event_id: event.event_id,
    timestamp: Number.isFinite(event.timestamp) ? event.timestamp : Date.now() / 1000,
    platform: "javascript",
    level: "error",
    environment: "production",
    exception: { values: exceptions },
  };
}

export const dropBreadcrumb = () => null;

export function startBrowserErrorReporting(paths) {
  if (globalThis.location?.origin !== origin) return;
  const appPaths = new Set(paths);
  const approvedEvents = new WeakSet();
  init({
    dsn: "https://5cd4adf35a7f04dbbb1113473d25a2f2@o4512425454206976.ingest.de.sentry.io/4512458523869264",
    defaultIntegrations: false,
    integrations: [globalHandlersIntegration()],
    sendDefaultPii: false,
    dataCollection: { userInfo: false },
    sendClientReports: false,
    beforeBreadcrumb: dropBreadcrumb,
    beforeSend(event) {
      const cleaned = scrubError(event, appPaths);
      if (cleaned) approvedEvents.add(cleaned);
      return cleaned;
    },
    transport(options) {
      const transport = makeFetchTransport({
        ...options,
        fetchOptions: { referrerPolicy: "no-referrer", credentials: "omit" },
      });
      return {
        flush: transport.flush,
        send([headers, items]) {
          // The SDK can bypass beforeSend for internal errors and add attachments after it.
          const item = items.find(([header, payload]) => header.type === "event" && approvedEvents.has(payload));
          return item ? transport.send([headers, [item]]) : Promise.resolve({});
        },
      };
    },
  });
}

// Runs once per server instance, before the first request is handled.
//
// Beside `app/` for the same reason as proxy.ts: with a `src` directory this is
// where Next looks, and a copy at the repository root would never run.
//
// Only checks and process-wide registrations belong here. This file is bundled
// apart from the application, so it holds its own copy of every module it
// imports: setting a variable in one of them changes nothing a page can see.

import type { Instrumentation } from "next";

export async function register() {
  // This hook runs in whichever runtimes the app uses, and the API client is
  // only ever used from this one.
  if (process.env.NEXT_RUNTIME !== "nodejs") return;

  const { requireBaseUrl } = await import("@/server/api/client");

  // Fail the boot rather than the first request. The API client itself builds
  // lazily so the application can be compiled without deployment configuration,
  // which leaves this as the place that still refuses to start without it.
  requireBaseUrl();

  const { registerTelemetry } = await import("@/server/telemetry/register");
  registerTelemetry();
}

/**
 * An error a page or an action did not handle. The reader is shown the digest,
 * so this line is what a report of one is looked up by. The route is its
 * pattern; the address it was reached at is left out.
 */
export const onRequestError: Instrumentation.onRequestError = async (error, _request, context) => {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;

  const { log } = await import("@/server/telemetry/log");
  const known = error instanceof Error ? error : null;

  log("error", "request.failed", {
    digest: known !== null && "digest" in known ? String(known.digest) : undefined,
    error: known?.name ?? "unknown",
    route: context.routePath,
    routeType: context.routeType,
  });
};

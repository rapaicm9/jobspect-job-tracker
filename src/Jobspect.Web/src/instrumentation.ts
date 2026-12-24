// Runs once per server instance, before the first request is handled.
//
// Beside `app/` for the same reason as proxy.ts: with a `src` directory this is
// where Next looks, and a copy at the repository root would never run.
//
// The OpenTelemetry registration goes here too, pointed at the collector the
// .NET hosts already report to.
//
// Only checks and process-wide registrations belong here. This file is bundled
// apart from the application, so it holds its own copy of every module it
// imports: setting a variable in one of them changes nothing a page can see.

export async function register() {
  // This hook runs in whichever runtimes the app uses, and the API client is
  // only ever used from this one.
  if (process.env.NEXT_RUNTIME !== "nodejs") return;

  const { requireBaseUrl } = await import("@/server/api/client");

  // Fail the boot rather than the first request. The API client itself builds
  // lazily so the application can be compiled without deployment configuration,
  // which leaves this as the place that still refuses to start without it.
  requireBaseUrl();
}

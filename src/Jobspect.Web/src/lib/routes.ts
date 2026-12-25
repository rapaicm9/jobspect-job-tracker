/**
 * Every page, as its pattern. What page speed is reported against, so an address
 * with an id or a query in it is never what gets sent.
 */
export const ROUTES = [
  "/",
  "/login",
  "/register",
  "/board",
  "/applications",
  "/applications/new",
  "/applications/[id]",
  "/analytics",
  "/reminders",
  "/settings",
  "/settings/plan",
  "/settings/custom-fields",
  "/settings/campaigns",
  "/settings/follow-ups",
] as const;

export type Route = (typeof ROUTES)[number];

/** The pattern a path matches, or null for one that is not a page here. */
export function routeOf(pathname: string): Route | null {
  const exact = ROUTES.find((route) => route === pathname);
  if (exact !== undefined) return exact;

  return /^\/applications\/[^/]+$/.test(pathname) ? "/applications/[id]" : null;
}

/** What means nothing without an account, and everything under it. */
export const SIGNED_IN_PREFIXES = [
  "/applications",
  "/board",
  "/analytics",
  "/reminders",
  "/settings",
] as const;

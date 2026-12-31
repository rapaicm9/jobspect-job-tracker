/**
 * How the list is shown, which is a preference rather than state.
 *
 * It lives in a cookie rather than the URL: the URL owns what is being looked at
 * - filters, sort, campaign - so that a link carries it, and nobody wants to
 * send someone a link that also changes their row height.
 *
 * Pure on purpose. Reading the cookie needs a request; deciding what it means
 * does not, and keeping them apart is what makes the parser testable.
 */

export const DENSITIES = ["comfortable", "compact"] as const;
export type Density = (typeof DENSITIES)[number];

/**
 * What a row can say after the company, in the order it says it. All off until
 * asked for: the line is there to tell one application from another, and these are
 * for whoever is comparing.
 */
export const DETAILS = ["location", "workMode", "source"] as const;
export type Detail = (typeof DETAILS)[number];

export interface ViewPreferences {
  density: Density;
  shown: readonly Detail[];
}

export const DEFAULT_VIEW_PREFERENCES: ViewPreferences = {
  // The comfortable row clears the coarse-pointer target floor without help.
  // Compact is a choice someone makes, not one made for them.
  density: "comfortable",
  shown: [],
};

export const VIEW_COOKIE = "__Host-jobspect.view";

/**
 * Only the server reads this, so it is closed to script for the same reason the
 * session cookie is. The `__Host-` prefix costs nothing and rules out a sibling
 * subdomain writing preferences this app would honour.
 */
export const VIEW_COOKIE_ATTRIBUTES = {
  httpOnly: true,
  secure: true,
  sameSite: "lax",
  path: "/",
  maxAge: 365 * 24 * 60 * 60,
} as const;

/**
 * Every field is validated and anything unreadable falls back to the default.
 *
 * The user can edit this cookie, so a value out of it is input rather than
 * something we wrote - a density of "tiny" or a detail that no longer exists has
 * to render a list rather than a stack trace.
 */
export function parseViewPreferences(value: string | null | undefined): ViewPreferences {
  if (typeof value !== "string" || value === "") return DEFAULT_VIEW_PREFERENCES;

  const parsed = new URLSearchParams(value);
  const shown = (parsed.get("shown") ?? "").split(",");

  return {
    density:
      DENSITIES.find((density) => density === parsed.get("density")) ??
      DEFAULT_VIEW_PREFERENCES.density,
    shown: DETAILS.filter((detail) => shown.includes(detail)),
  };
}

export function serialiseViewPreferences(preferences: ViewPreferences): string {
  return new URLSearchParams({
    density: preferences.density,
    shown: preferences.shown.join(","),
  }).toString();
}

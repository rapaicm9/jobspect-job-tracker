import { parseAsStringLiteral } from "nuqs/server";

/**
 * Which date a link to an application opens it ready to add.
 *
 * In the URL so that a move in the list can offer the one it has made necessary. Without
 * a date there is no reminder, and the date is entered on the application's own page.
 */
export const ADDING_PARAM = "add";

export const addingParser = parseAsStringLiteral(["interview", "decision"] as const);
export type Adding = NonNullable<ReturnType<typeof addingParser.parse>>;

export function addingHref(applicationId: string, adding: Adding): string {
  return `/applications/${applicationId}?${ADDING_PARAM}=${adding}`;
}

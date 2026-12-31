import "server-only";

import { api } from "@/server/api/client";
import { ACTIVE_STAGES, STAGES } from "@/lib/enums";
import { requireSession } from "@/server/dal";
import { callAuthenticated } from "@/server/session/call";

import { DEFAULT_FILTERS, type ApplicationFilters } from "../filters";
import { toApplicationRow, type ApplicationRow } from "../to-application-row";

/**
 * The client's own page size rather than the server's default.
 *
 * The API defaults to 25 and caps at 100, but a default is not a promise - and
 * every page after the first asks for the same number, so it has to be a value
 * this side of the wire.
 */
export const PAGE_SIZE = 25;

/**
 * The most the endpoint will return in one page, which it refuses to exceed
 * rather than silently trimming. The board asks for it: four columns each read
 * once, so a column that cannot be walked has to say so instead of being paged.
 */
export const MAX_PAGE_SIZE = 100;

export type ApplicationPage =
  | { kind: "page"; rows: ApplicationRow[]; nextCursor: string | null }
  /**
   * The cursor no longer describes this list. ADR 0008 invalidates one in flight
   * when the order changes, and the answer is to walk again from the top rather
   * than to tell the user something they did not do went wrong.
   */
  | { kind: "reset" }
  /** A custom-field filter the API would not take, and its sentence saying why. */
  | { kind: "refused"; detail: string }
  | { kind: "failed" };

/**
 * Unknown stages are dropped rather than forwarded.
 *
 * The URL is user input, and its stages are parsed as plain strings. Sending an
 * unrecognised value on would turn a typo in a query string into a 422 the user
 * cannot act on; ignoring it shows them the list they can have.
 */
function knownAmong(members: readonly string[], values: readonly string[]): string[] {
  return values.filter((value) => members.includes(value));
}

export interface ListApplicationsOptions {
  filters?: ApplicationFilters;
  cursor?: string | null;
  /**
   * Overridden only by a caller that reads a set once rather than walking it.
   * Not reachable from `fetchApplicationsPage`, whose schema deliberately does
   * not carry it: that export is a public endpoint, and the page size is not a
   * thing a forged call gets to choose.
   */
  limit?: number;
  /** Particular applications, for a caller that already knows which. */
  ids?: readonly string[];
}

export async function listApplications({
  filters = DEFAULT_FILTERS,
  cursor = null,
  limit = PAGE_SIZE,
  ids = [],
}: ListApplicationsOptions = {}): Promise<ApplicationPage> {
  const session = await requireSession();

  const stage = knownAmong(STAGES, filters.stage);
  const lane = knownAmong(ACTIVE_STAGES, filters.lane);
  const query = (filters.query ?? "").trim();

  const result = await callAuthenticated(session, (init) =>
    api.GET("/api/v1/applications", {
      ...init,
      params: {
        query: {
          limit,
          ...(ids.length > 0 ? { ids: [...ids] } : {}),
          // The endpoint refuses a blank one: asked for a match, it will not answer
          // with everything.
          ...(query !== "" ? { query } : {}),
          // One order, and always a direction with it: the endpoint refuses two
          // orders at once, and refuses a direction with nothing to apply to.
          ...(filters.sortCustomFieldId === null
            ? { sortBy: filters.sortBy }
            : { sortCustomFieldId: filters.sortCustomFieldId }),
          sortDirection: filters.sortDirection,
          // Both or neither, which the endpoint insists on.
          ...(filters.customFieldId !== null && filters.customFieldValue !== null
            ? { customFieldId: filters.customFieldId, customFieldValue: filters.customFieldValue }
            : {}),
          // Omitted entirely when empty. An empty repeated parameter is not the
          // same request as an absent one, and only one of them means "every
          // stage".
          ...(stage.length > 0 ? { stage } : {}),
          ...(lane.length > 0 ? { pipelineStage: lane } : {}),
          // Omitted when the URL carries no scope, which the API reads as every
          // campaign on the account.
          ...(filters.campaignId !== null ? { campaignId: filters.campaignId } : {}),
          ...(cursor !== null ? { cursor } : {}),
        },
      },
    }),
  );

  if (!result.ok) {
    switch (result.failure.kind) {
      case "cursor-reset":
        return { kind: "reset" };
      case "field-error":
        return {
          kind: "refused",
          detail: result.failure.problem.detail ?? "That filter could not be used.",
        };
      default:
        return { kind: "failed" };
    }
  }

  return {
    kind: "page",
    rows: result.data.items.map(toApplicationRow),
    nextCursor: result.data.nextCursor,
  };
}

/**
 * The first page, for the Server Component that renders it.
 *
 * Throws where the paged read returns, because the two failures mean different
 * things at this point: the route's error boundary is the right answer for a
 * first page nobody can read, and there is no earlier page to fall back to.
 */
export async function listFirstPage(
  filters: ApplicationFilters,
): Promise<{ rows: ApplicationRow[]; nextCursor: string | null; refused: string | null }> {
  const page = await listApplications({ filters });

  // A refused filter is the reader's to change, and the bar that changes it is
  // on this page rather than behind its error boundary.
  if (page.kind === "refused") return { rows: [], nextCursor: null, refused: page.detail };

  if (page.kind !== "page") {
    throw new Error(`The applications list could not be read: ${page.kind}.`);
  }

  return { rows: page.rows, nextCursor: page.nextCursor, refused: null };
}

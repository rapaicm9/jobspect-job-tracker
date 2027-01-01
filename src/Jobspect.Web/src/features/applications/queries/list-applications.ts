import "server-only";

import { api } from "@/server/api/client";
import { ACTIVE_STAGES, STAGES } from "@/lib/enums";
import { tooManyRequests } from "@/lib/rate-limit";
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
  /** The budget is spent. Retrying now is what keeps it spent. */
  | { kind: "rate-limited"; retryAfterSeconds: number | null }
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
  /** The account's own fields each row brings its answers to. */
  fields?: readonly string[];
}

export async function listApplications({
  filters = DEFAULT_FILTERS,
  cursor = null,
  limit = PAGE_SIZE,
  ids = [],
  fields = [],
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
          ...(fields.length > 0 ? { showCustomFieldId: [...fields] } : {}),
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
      case "rate-limited":
        return { kind: "rate-limited", retryAfterSeconds: result.failure.retryAfterSeconds };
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

/** Why there is no first page, and what to say about it. */
export type FirstPageProblem =
  /** The filter is at fault, and the reader can change it. */
  | { kind: "refused"; text: string }
  /** Nothing they did, and asking again may well work. */
  | { kind: "unread"; text: string };

export interface FirstPage {
  rows: ApplicationRow[];
  nextCursor: string | null;
  /** No rows because of this, and not because there are none. */
  problem: FirstPageProblem | null;
}

/** A first page that could not be read, saying how long to wait when the API did. */
export function unreadPage(failure: {
  kind: string;
  retryAfterSeconds?: number | null;
}): FirstPage {
  const text =
    failure.kind === "rate-limited"
      ? tooManyRequests(failure.retryAfterSeconds ?? null)
      : "Nothing you recorded has changed. Trying again usually works.";

  return { rows: [], nextCursor: null, problem: { kind: "unread", text } };
}

/**
 * The first page, for the Server Component that renders it.
 *
 * A failure is returned here too. It costs the rows, and the title, the strip and the
 * filters that would undo it all stand without them - which the route's error boundary
 * would take away.
 */
export async function listFirstPage(
  filters: ApplicationFilters,
  fields: readonly string[],
): Promise<FirstPage> {
  const page = await listApplications({ filters, fields });

  switch (page.kind) {
    case "page":
      return { rows: page.rows, nextCursor: page.nextCursor, problem: null };
    case "refused":
      return { rows: [], nextCursor: null, problem: { kind: "refused", text: page.detail } };
    default:
      return unreadPage(page);
  }
}

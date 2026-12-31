import "server-only";

import { ACTIVE_STAGES } from "@/lib/enums";

import { DEFAULT_FILTERS } from "../filters";
import { ownDatesOf, type OwnDate, type Reading } from "../next-date";

import { listApplications, MAX_PAGE_SIZE } from "./list-applications";

/** One to look at, and the two after it. */
const SHOWN = 3;

export type ComingUp = { kind: "loaded"; dates: OwnDate[] } | { kind: "failed" };

/**
 * The next interviews and offer decisions, over the open applications.
 *
 * A read of its own rather than a look at the first page of the list, which may be
 * filtered, sorted another way or searched. One page is enough of it: the order puts
 * every application with a date ahead of it first, and a hundred of those is more
 * than anybody has.
 *
 * A failure is returned rather than thrown, so that it costs the strip and not the
 * list under it.
 */
export async function listComingUp(campaignId: string | null, reading: Reading): Promise<ComingUp> {
  const page = await listApplications({
    filters: { ...DEFAULT_FILTERS, stage: [...ACTIVE_STAGES], campaignId },
    limit: MAX_PAGE_SIZE,
  });
  if (page.kind !== "page") return { kind: "failed" };

  return { kind: "loaded", dates: ownDatesOf(page.rows, reading).slice(0, SHOWN) };
}

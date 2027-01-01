import "server-only";

import { ACTIVE_STAGES } from "@/lib/enums";

import { DEFAULT_FILTERS } from "../filters";
import { ownDatesOf, type OwnDate, type Reading } from "../next-date";

import { listApplications, MAX_PAGE_SIZE } from "./list-applications";

export type ComingUp = { kind: "loaded"; dates: OwnDate[] } | { kind: "failed" };

/**
 * What is owed and what is next, over the open applications.
 *
 * A read of its own rather than a look at the first page of the list, which may be
 * filtered, sorted another way or searched. One page is enough of it: the order puts
 * every application with a date ahead of it first, and before those the ones whose date
 * has gone and is still owed something. A hundred of them is more than anybody has.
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

  return { kind: "loaded", dates: ownDatesOf(page.rows, reading) };
}

import "server-only";

import { ACTIVE_STAGES } from "@/lib/enums";

import { DEFAULT_FILTERS } from "../filters";
import type { PanelRead } from "../panel-read";
import type { ApplicationRow } from "../to-application-row";

import { listApplications, MAX_PAGE_SIZE } from "./list-applications";

/**
 * The open applications with something owed or something next on them, for the strip.
 *
 * A read of its own rather than a look at the first page of the list, which may be
 * filtered, sorted another way or searched. One page is enough of it: the order puts
 * every application with a date ahead of it first, and before those the ones whose date
 * has gone and is still owed something. A hundred of them is more than anybody has.
 *
 * A failure is returned rather than thrown, so that it costs the strip and not the
 * list under it.
 */
export async function listComingUp(campaignId: string | null): Promise<PanelRead<ApplicationRow>> {
  const page = await listApplications({
    filters: { ...DEFAULT_FILTERS, stage: [...ACTIVE_STAGES], campaignId },
    limit: MAX_PAGE_SIZE,
  });

  return page.kind === "page" ? { kind: "loaded", items: page.rows } : { kind: "failed" };
}

import "server-only";

import type { MoveOutcome } from "@/lib/move-outcome";

import { NEWEST_FIRST } from "./filters";
import { listApplications } from "./queries/list-applications";
import type { TransitionResult } from "./request-transition";
import type { ApplicationRow } from "./to-application-row";

/** What moving a row can answer: the outcome, and the row as it now stands. */
export type RowMoveResult =
  | Exclude<MoveOutcome, { kind: "moved" }>
  /** Null when the row could not be read again. The move still happened. */
  | { kind: "moved"; row: ApplicationRow | null };

/**
 * Reads the row again once it has moved, for the list to put in place of its own.
 *
 * The list is a client cache that no later render can correct, so what it needs has
 * to come back with the write. Working it out in the browser would get a reopened
 * application wrong: a closed row carries no next interview, whatever is in its diary.
 */
export async function rowAfterMove(
  applicationId: string,
  result: TransitionResult,
): Promise<RowMoveResult> {
  if (result.kind !== "moved") return result;

  const page = await listApplications({ filters: NEWEST_FIRST, ids: [applicationId], limit: 1 });

  return { kind: "moved", row: page.kind === "page" ? (page.rows[0] ?? null) : null };
}

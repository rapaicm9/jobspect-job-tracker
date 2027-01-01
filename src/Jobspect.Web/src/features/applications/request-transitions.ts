import "server-only";

import { revalidatePath } from "next/cache";

import { toMoveAnswer, type MoveAnswer, type Stage } from "@/lib/enums";
import type { MoveOutcome } from "@/lib/move-outcome";
import { api } from "@/server/api/client";
import { idempotencyHeaders, withInFlightRetry } from "@/server/api/idempotency";
import { requireSession } from "@/server/dal";
import { callAuthenticated } from "@/server/session/call";

import { NEWEST_FIRST } from "./filters";
import { listApplications, MAX_PAGE_SIZE } from "./queries/list-applications";
import { refusalFor } from "./request-transition";
import type { ApplicationRow } from "./to-application-row";

/** What moving several rows can answer: a refusal of all of them, or an answer for each. */
export type RowMovesResult =
  | Exclude<MoveOutcome, { kind: "moved" }>
  | {
      kind: "answered";
      moved: string[];
      /** The pipeline would not, which here is because they were there already. */
      already: string[];
      gone: string[];
      /**
       * The ones that are still there, as they now stand, for the list to put in place
       * of its own. Empty when they could not be read again. The moves still happened.
       */
      rows: ApplicationRow[];
    };

/** The one request behind closing out several rows and behind putting them back. */
export async function requestTransitions(
  moves: readonly { applicationId: string; targetStage: Stage }[],
  idempotencyKey: string,
): Promise<RowMovesResult> {
  const session = await requireSession();

  const result = await withInFlightRetry(idempotencyKey, (key) =>
    callAuthenticated(session, (init) =>
      api.POST("/api/v1/applications/transitions", {
        ...init,
        body: { moves: [...moves] },
        headers: { ...init.headers, ...idempotencyHeaders(key) },
      }),
    ),
  );

  if (!result.ok) return refusalFor(result.failure);

  // Every detail page rather than each of a hundred by name.
  revalidatePath("/(app)/applications/[id]", "page");
  revalidatePath("/applications");
  revalidatePath("/board");

  const answers = result.data.results.map((each) => ({
    id: each.applicationId,
    answer: toMoveAnswer(each.outcome),
  }));
  const idsOf = (wanted: MoveAnswer) =>
    answers.filter(({ answer }) => answer === wanted).map(({ id }) => id);
  const moved = idsOf("Moved");
  const already = idsOf("Illegal");
  const ids = [...moved, ...already];

  const page =
    ids.length === 0
      ? null
      : await listApplications({ filters: NEWEST_FIRST, ids, limit: MAX_PAGE_SIZE });

  return {
    kind: "answered",
    moved,
    already,
    gone: idsOf("NotFound"),
    rows: page?.kind === "page" ? page.rows : [],
  };
}

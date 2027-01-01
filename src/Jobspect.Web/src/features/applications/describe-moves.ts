import type { TerminalStage } from "@/lib/enums";
import { successFor, undoneFor } from "@/lib/move-outcome";

import { describeRow, type ApplicationRow } from "./to-application-row";

type Rows = readonly ApplicationRow[];

/** One by its name, and more than one by how many. */
export function nameRows(rows: Rows, noun = "applications"): string {
  const [only] = rows;

  return rows.length === 1 && only !== undefined
    ? describeRow(only)
    : `${String(rows.length)} ${noun}`;
}

const were = (rows: Rows) => (rows.length === 1 ? "was" : "were");

/** What became of the ones that are not there any more, after what became of the rest. */
function missed(gone: Rows, others: Rows, done: string): string[] {
  if (gone.length === 0) return [];

  const why = gone.length === 1 ? "it no longer exists" : "they no longer exist";
  return others.length === 0
    ? [`${nameRows(gone)} ${were(gone)} not ${done}: ${why}.`]
    : [`${nameRows(gone, "others")} ${were(gone)} not: ${why}.`];
}

export interface ClosedOut {
  moved: Rows;
  /** Closed out as the same thing somewhere else, since the list was read. */
  already: Rows;
  gone: Rows;
}

/** What closing out several is announced as. The ones it missed are named. */
export function closedOutAs({ moved, already, gone }: ClosedOut, outcome: TerminalStage): string {
  return [
    ...(moved.length > 0 ? [successFor(nameRows(moved), outcome)] : []),
    ...(already.length > 0
      ? [
          `${nameRows(already, moved.length > 0 ? "others" : "applications")} ${were(already)} already ${outcome}.`,
        ]
      : []),
    ...missed(gone, moved, "closed out"),
  ].join(" ");
}

/** What taking that back is announced as, with each row as it was before it was closed. */
export function putBack(
  { back, gone }: { back: Rows; gone: Rows },
  outcome: TerminalStage,
): string {
  const [only] = back;
  const said =
    only === undefined
      ? []
      : back.length === 1
        ? [undoneFor(describeRow(only), outcome, only.stage)]
        : [
            `${nameRows(back)} are back where they were. Their reminders stay off until you change one of their dates.`,
          ];

  return [...said, ...missed(gone, back, "put back")].join(" ");
}

import { isActiveStage, type TerminalStage } from "@/lib/enums";

import type { ApplicationRow } from "./to-application-row";

/** As many as the API moves in one request. */
export const MAX_SELECTED = 100;

/**
 * What several can be closed out as. Not as Accepted, which the pipeline allows from an
 * offer alone and nobody does to several jobs at once.
 */
export const CLOSE_SEVERAL_AS = [
  "Rejected",
  "Withdrawn",
  "Ghosted",
] as const satisfies readonly TerminalStage[];

export type SeveralOutcome = (typeof CLOSE_SEVERAL_AS)[number];

/** Rows picked out of the list, while there is any picking going on. */
export interface Selection {
  /** What the list was narrowed to when they were picked. */
  of: string;
  ids: ReadonlySet<string>;
  /** The last one pressed, which is the other end of a range. */
  last: string | null;
}

export function nothingSelected(of: string): Selection {
  return { of, ids: new Set(), last: null };
}

/** Closing out is for what is open. */
export function canSelect({ stage }: ApplicationRow): boolean {
  return isActiveStage(stage);
}

/**
 * The selection once a row has been pressed, with everything between it and the last one
 * when a range was asked for.
 *
 * @param selectable The rows that can be picked, in the order they are listed.
 */
export function withPressed(
  selection: Selection,
  selectable: readonly string[],
  { id, isOn, isRange }: { id: string; isOn: boolean; isRange: boolean },
): Selection {
  const from = isRange && selection.last !== null ? selectable.indexOf(selection.last) : -1;
  const to = selectable.indexOf(id);
  const pressed = from === -1 ? [id] : selectable.slice(Math.min(from, to), Math.max(from, to) + 1);

  // From what is listed and not from what was, or a row that has gone would still count.
  const ids = new Set(selectable.filter((each) => selection.ids.has(each)));
  for (const each of pressed) {
    if (!isOn) ids.delete(each);
    else if (ids.size < MAX_SELECTED) ids.add(each);
  }

  return { ...selection, ids, last: id };
}

/** Every row that can be picked, or as many of them as can be closed out at once. */
export function withEvery(selection: Selection, selectable: readonly string[]): Selection {
  return { ...selection, ids: new Set(selectable.slice(0, MAX_SELECTED)) };
}

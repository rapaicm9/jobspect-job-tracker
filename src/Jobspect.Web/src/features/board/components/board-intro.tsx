import { hasNothingActive, isBoardEmpty, type Board, type ClosedCount } from "../board";

/** "31 closed applications are in the list.", as far as one bounded read can say. */
function whereClosedAre(closed: ClosedCount): string {
  if (closed.kind === "failed") return "Closed applications are in the list.";
  if (closed.atLeast) return `${String(closed.count)}+ closed applications are in the list.`;

  return closed.count === 1
    ? "1 closed application is in the list."
    : `${String(closed.count)} closed applications are in the list.`;
}

export interface BoardIntroProps {
  board: Board;
  /** Whether this is one campaign, which may not be the only one with anything in it. */
  scoped: boolean;
}

/**
 * The sentence under the title.
 *
 * It explains how to move a card only while there is one. The columns stay where
 * they are either way: the last card may have been closed out a moment ago, and the
 * message that can undo it is on the board.
 */
export function BoardIntro({ board, scoped }: BoardIntroProps) {
  if (isBoardEmpty(board)) return "Your four active stages, side by side.";

  if (hasNothingActive(board.columns)) {
    const where = scoped
      ? "Nothing active in this campaign right now."
      : "Nothing active right now.";

    return `${where} ${whereClosedAre(board.closed)}`;
  }

  return "Your four active stages, side by side. Drag a card, or use its menu, to move it on or close it out.";
}

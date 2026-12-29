import { cn } from "@/lib/utils";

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

const SENTENCE = "text-sm text-pretty text-muted-foreground";

/**
 * The sentence under the title.
 *
 * It explains how to move a card only while there is one, and leaves dragging out of
 * it for a finger, which cannot. A phone goes without: the cards are what it is short
 * of room for, and each has its menu in plain sight. It does get told when there is
 * nothing here, which nothing else on the screen says.
 *
 * The columns stay where they are either way. The last card may have been closed out
 * a moment ago, and the message that can undo it is on the board.
 */
export function BoardIntro({ board, scoped }: BoardIntroProps) {
  if (hasNothingActive(board.columns) && !isBoardEmpty(board)) {
    return (
      <p className={cn(SENTENCE, "max-sm:order-last max-sm:w-full")}>
        {scoped ? "Nothing active in this campaign right now." : "Nothing active right now."}{" "}
        {whereClosedAre(board.closed)}
      </p>
    );
  }

  return (
    <p className={cn(SENTENCE, "max-sm:hidden")}>
      Your four active stages, side by side.
      {!isBoardEmpty(board) && (
        <>
          {" "}
          <span className="pointer-coarse:hidden">
            Drag a card, or use its menu, to move it on or close it out.
          </span>
          <span className="hidden pointer-coarse:inline">
            Use a card&apos;s menu to move it on or close it out.
          </span>
        </>
      )}
    </p>
  );
}

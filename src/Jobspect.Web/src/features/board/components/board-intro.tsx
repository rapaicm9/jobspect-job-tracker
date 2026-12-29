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

// While a card has the keyboard's focus. Nothing on the board says that the arrows
// work there, and dragging is no use to whoever needs to know.
const ON_FOR_KEYBOARD = "[main:has([data-card-link]:focus-visible)_&]:inline";
const OFF_FOR_KEYBOARD = "[main:has([data-card-link]:focus-visible)_&]:hidden";

export const SENTENCE = "order-last w-full text-sm text-pretty text-muted-foreground";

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
      <p className={SENTENCE}>
        {scoped ? "Nothing active in this campaign right now." : "Nothing active right now."}{" "}
        {whereClosedAre(board.closed)}
      </p>
    );
  }

  return (
    <p className={cn(SENTENCE, "max-sm:hidden")}>
      {isBoardEmpty(board) ? "Your four active stages, side by side." : <HowToMove />}
    </p>
  );
}

/** What the sentence says while there is a card to move. */
export function HowToMove() {
  return (
    <>
      Your four active stages, side by side.{" "}
      <span className={cn("pointer-coarse:hidden", OFF_FOR_KEYBOARD)}>
        Drag a card, or use its menu, to move it on or close it out.
      </span>
      <span className={cn("hidden", ON_FOR_KEYBOARD)}>
        Arrow keys go from card to card, and Tab to a card&apos;s menu.
      </span>
      <span className="hidden pointer-coarse:inline">
        Use a card&apos;s menu to move it on or close it out.
      </span>
    </>
  );
}

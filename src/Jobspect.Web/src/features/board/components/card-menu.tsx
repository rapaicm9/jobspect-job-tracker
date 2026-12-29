"use client";

// Client-owned because a menu is open or it is not.

import type { Menu } from "@base-ui/react/menu";
import { EllipsisVertical } from "lucide-react";

import type { ActiveStage, Stage } from "@/lib/enums";
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "@/ui/dropdown-menu";
import { MoveMenuItems } from "@/ui/move-menu";

import { describeCard, type BoardCard } from "../board";
import { movesFrom } from "../drag";

/** The card a menu was opened on. */
export interface CardMenuSubject {
  card: BoardCard;
  stage: ActiveStage;
}

/** What ties every card's button to the one menu there is. */
export type CardMenuHandle = Menu.Handle<CardMenuSubject>;

export interface CardMenuButtonProps extends CardMenuSubject {
  menu: CardMenuHandle;
  /** Whether Tab stops here, which it does beside the card it stops at. */
  isStop: boolean;
}

/**
 * The way to move a card for anyone who is not dragging it, and the only one with
 * a keyboard or a finger. Always on the card rather than on hover, which neither of
 * those has.
 */
export function CardMenuButton({ card, stage, menu, isStop }: CardMenuButtonProps) {
  return (
    <DropdownMenuTrigger
      handle={menu}
      payload={{ card, stage }}
      // How the board finds this again after a move. See `BoardDrag`.
      data-card-menu={card.id}
      // Which card, because a column of identical buttons is not what a screen
      // reader should hear. With the company, since one role applied for twice is
      // ordinary.
      aria-label={`Move ${describeCard(card)}`}
      tabIndex={isStop ? 0 : -1}
      // The card around this got denser and this did not: `--target-min` is 44px
      // under a finger. Placed by its corner, so that the dots are level with the first
      // line of the role whichever size it is.
      //
      // Over the link, which covers the rest of the card.
      className="absolute top-1 right-1.5 z-1 inline-flex size-(--control-height-sm) min-h-(--target-min) min-w-(--target-min) scroll-mt-14 scroll-mb-24 items-center justify-center rounded-lg text-muted-foreground outline-none hover:bg-accent hover:text-accent-foreground focus-visible:ring-3 focus-visible:ring-focus-ring data-popup-open:bg-accent data-popup-open:text-accent-foreground pointer-coarse:-top-0.5 pointer-coarse:right-0"
    >
      <EllipsisVertical aria-hidden="true" className="size-4" />
    </DropdownMenuTrigger>
  );
}

export interface CardMenuProps {
  menu: CardMenuHandle;
  onOpen: () => void;
  onMove: (subject: CardMenuSubject, to: Stage, byKeyboard: boolean) => void;
  returnFocus: () => HTMLElement | null;
}

/**
 * One menu for the whole board, holding whichever card it was opened on.
 *
 * A menu each would be four hundred of them on a full board, all but one never
 * opened.
 */
export function CardMenu({ menu, onOpen, onMove, returnFocus }: CardMenuProps) {
  return (
    <DropdownMenu
      handle={menu}
      onOpenChange={(open) => {
        if (open) onOpen();
      }}
    >
      {({ payload }: { payload: CardMenuSubject | undefined }) => (
        // The cards under it are the same colour, so it needs more of an edge here than
        // a menu over the page does.
        <DropdownMenuContent
          align="end"
          className="w-auto ring-border-strong"
          finalFocus={returnFocus}
        >
          {payload !== undefined && (
            <MoveMenuItems
              from={payload.stage}
              {...movesFrom(payload.stage)}
              onMove={(to, event) => {
                // A key press reports no clicks.
                onMove(payload, to, event.detail === 0);
              }}
            />
          )}
        </DropdownMenuContent>
      )}
    </DropdownMenu>
  );
}

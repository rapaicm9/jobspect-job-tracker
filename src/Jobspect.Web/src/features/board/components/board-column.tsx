"use client";

// Client-owned because the column is the drop target.

import { pointerIntersection } from "@dnd-kit/collision";
import { useDragOperation, useDroppable } from "@dnd-kit/react";
import Link from "next/link";
import { useState } from "react";

import type { ActiveStage } from "@/lib/enums";
import { cn } from "@/lib/utils";
import { RefreshButton } from "@/ui/refresh-button";
import { StageMark } from "@/ui/stage-mark";

import { columnHeadingId, type BoardColumn as Column } from "../board";
import { stagesAcceptedBy } from "../drag";
import { cardHref, stageListHref } from "../links";

import { BoardCard } from "./board-card";
import { COLUMN_WIDTH } from "./board-layout";
import type { CardMenuHandle } from "./card-menu";
import { ColumnCount } from "./column-names";
import { dropTargetClass, QUIET_IN_TARGET } from "./drop-target";

/**
 * A move is a view transition, and while one runs the browser paints whatever is
 * named above whatever is not. The cards are named, so without these a card
 * scrolled under a heading comes out over the top of it until the move is done.
 *
 * Spelled out because a class has to be: it cannot be put together from a stage,
 * and the policy leaves no style attribute to put it in instead.
 */
const HEADING_LAYER: Record<ActiveStage, string> = {
  Applied: "[view-transition-name:heading-applied]",
  Screening: "[view-transition-name:heading-screening]",
  Interview: "[view-transition-name:heading-interview]",
  Offer: "[view-transition-name:heading-offer]",
};

export interface BoardColumnProps {
  column: Column;
  campaignId: string | null;
  menu: CardMenuHandle;
}

/**
 * One stage, and everything the client can honestly say about it.
 *
 * The heading carries the stage and a number, and the number is what the column
 * is *showing* rather than what the stage holds - the API returns no totals, so a
 * total is not a figure this client has. That distinction is why a truncated
 * column has a line under it saying so, and why the count is read out to a screen
 * reader with the same qualification the eye gets.
 */
export function BoardColumn({ column, campaignId, menu }: BoardColumnProps) {
  const headingId = columnHeadingId(column.stage);

  /** The card Tab stops at: the last one here to have had focus, or the first. */
  const [stoppedAt, setStoppedAt] = useState<string | null>(null);
  const cards = column.kind === "loaded" ? column.cards : [];
  const stop = cards.find(({ id }) => id === stoppedAt) ?? cards[0];

  const { source } = useDragOperation();
  const accepts =
    source != null &&
    column.kind === "loaded" &&
    stagesAcceptedBy(column.stage).includes(source.type as ActiveStage);

  const { ref, isDropTarget } = useDroppable({
    id: column.stage,
    accept: stagesAcceptedBy(column.stage),
    // Where the pointer is, and nothing else. The default falls back to whatever
    // the card overlaps, and a card is as wide as a column: nudged sideways and
    // let go, it moved to the column beside the one it was still being held over.
    collisionDetector: pointerIntersection,
    // A column whose read failed could not show the result of a move into it, so
    // it does not offer to receive one.
    disabled: column.kind === "failed",
  });

  return (
    <section
      ref={ref}
      aria-labelledby={headingId}
      data-over={isDropTarget || undefined}
      className={cn(
        "flex flex-col gap-3 p-1 lg:pt-3",
        COLUMN_WIDTH,
        dropTargetClass(accepts, isDropTarget),
      )}
    >
      {/* Held at the top of the screen for as long as its cards are on it, so that a
          card carried up from low in a column is carried to somewhere with a name.
          Painted in the column's own colour, since the cards pass underneath.

          Below `lg` the board scrolls sideways and nothing in it can do this, so
          `ColumnNames` draws the names and this one is there to be read out. */}
      <div
        className={cn(
          "flex items-baseline justify-between gap-2 border-b border-border bg-inherit pb-2 [view-transition-class:pinned] max-lg:sr-only lg:sticky lg:top-0 lg:z-10 lg:-mt-3 lg:pt-3",
          HEADING_LAYER[column.stage],
        )}
      >
        {/* Focusable from script only: it is where focus goes when the last card in
            the column is closed out. */}
        <h2
          id={headingId}
          tabIndex={-1}
          className="text-base font-semibold tracking-tight text-foreground"
        >
          <StageMark stage={column.stage} className="mr-2" />
          {column.stage}
        </h2>

        {column.kind === "loaded" && (
          <p className="text-xs">
            <ColumnCount column={column} />
            <span className="sr-only">
              {column.truncated
                ? " shown, more not loaded"
                : column.cards.length === 1
                  ? " application"
                  : " applications"}
            </span>
          </p>
        )}
      </div>

      {column.kind === "failed" ? (
        // One column, not the page. The other three are still the answer to what
        // the reader came for, and blanking the board to report one outage would
        // take away the ones that work.
        <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed border-border px-3 py-6 text-center text-sm text-muted-foreground">
          <p>{column.stage} could not be loaded.</p>
          <RefreshButton />
        </div>
      ) : column.cards.length === 0 ? (
        // One line, not an illustration. A job search legitimately has nothing in
        // Offer, and dressing that up as an event would be wrong about it.
        <p
          className={cn(
            "rounded-lg border border-dashed border-border px-3 py-6 text-center text-sm",
            QUIET_IN_TARGET,
          )}
        >
          Nothing in this stage.
        </p>
      ) : (
        <>
          <ul className="flex flex-col gap-1.5">
            {column.cards.map((card) => (
              <BoardCard
                key={card.id}
                card={card}
                stage={column.stage}
                menu={menu}
                href={cardHref(card.id, campaignId)}
                isStop={card.id === stop?.id}
                onFocus={setStoppedAt}
              />
            ))}
          </ul>

          {column.truncated && (
            // Silent truncation is the one failure on a board that nobody can
            // detect by looking. The list is where the rest of them are: it walks
            // a set that size, and it sorts and filters one, which is the whole
            // reason the board hands off rather than growing a walk of its own.
            <p className={cn("text-xs", QUIET_IN_TARGET)}>
              Showing the first {column.cards.length}. More are not loaded —{" "}
              <Link
                href={stageListHref(column.stage, campaignId)}
                className="font-medium text-foreground underline underline-offset-4"
              >
                see every {column.stage} application
              </Link>
              .
            </p>
          )}
        </>
      )}
    </section>
  );
}

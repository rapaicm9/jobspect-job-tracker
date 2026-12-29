"use client";

// Client-owned because the names above the columns have to follow them sideways.

import { useEffect, useLayoutEffect, useRef, useState } from "react";

import { cn } from "@/lib/utils";

import { columnHeadingId, hasNothingActive, type BoardColumn as Column } from "../board";
import { cardBeside } from "../keyboard";

import { BoardColumn } from "./board-column";
import type { CardMenuHandle } from "./card-menu";
import { CloseOutZone } from "./close-out-zone";
import { BOARD_GRID, BOARD_OUTSET } from "./board-layout";
import { ColumnNames } from "./column-names";
import { StageLinks } from "./stage-links";

export interface BoardColumnsProps {
  columns: Column[];
  campaignId: string | null;
  menu: CardMenuHandle;
}

/**
 * How far along the board was left, for as long as the page has been open.
 *
 * Opening a card takes the board away and coming back builds a new one, which began
 * at Applied however far along the card was. Only in memory: after a reload the
 * server has already drawn the board from the start, and moving it then would be the
 * page shifting under whoever is reading it.
 */
let leftAt = 0;

/**
 * Four columns side by side with the close-out rail after them, and sideways
 * scrolling below `lg` rather than a stack.
 *
 * The list's rule - below 768px the table becomes cards, because a horizontal
 * scrollbar on a primary screen is worse than a different layout - does not
 * transfer here. A board is a spatial arrangement, which is what makes dragging
 * one card into another column mean something; stacking it produces a list with
 * headings, and the list already exists and is better at being one.
 *
 * The close-out area has a track of its own after them and is always in it. One that
 * appeared with the gesture would resize the four columns at the moment a card is
 * lifted, moving every drop target after dnd-kit has measured it. Where nothing can
 * be dragged there is nothing to drop there, and the columns have the room instead.
 */
export function BoardColumns({ columns, campaignId, menu }: BoardColumnsProps) {
  const namesRef = useRef<HTMLDivElement>(null);
  const boardRef = useRef<HTMLDivElement>(null);

  /** The column at the left edge, for the links that say which one that is. */
  const [current, setCurrent] = useState(0);

  const follow = () => {
    const board = boardRef.current;
    if (board === null) return;

    if (namesRef.current !== null) namesRef.current.scrollLeft = board.scrollLeft;
    setCurrent(columnAt(board, columns.length));
  };

  // Before it is painted, so that it is not seen to move.
  useLayoutEffect(() => {
    const board = boardRef.current;
    if (board !== null && board.scrollLeft === 0) board.scrollLeft = leftAt;
  }, []);

  // Once by hand, because the board may have been scrolled before there was
  // anything here to hear about it.
  useEffect(follow, [columns.length]);

  const showColumn = (index: number) => {
    const board = boardRef.current;
    const column = columns[index];
    const target = board?.children[index];
    if (board === null || column === undefined || !(target instanceof HTMLElement)) return;

    const behavior = matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth";
    board.scrollTo({ left: target.offsetLeft, behavior });

    // From low in a long column to the top of the next, which may well be a short one.
    const above = board.parentElement?.getBoundingClientRect().top ?? 0;
    if (above < 0) window.scrollBy({ top: above, behavior });

    document.getElementById(columnHeadingId(column.stage))?.focus({ preventScroll: true });
  };

  return (
    <div className="-mt-2 flex flex-1 flex-col max-lg:gap-2">
      <ColumnNames ref={namesRef} columns={columns} />
      <StageLinks columns={columns} current={current} onPick={showColumn} />

      {/* `relative` so that the columns' visually hidden text, which is absolutely
          placed, is clipped here with them instead of widening the page.

          `flex-1` because a column is a place to drop things, and with one card on
          the board it would otherwise end two lines under its heading. */}
      <div
        ref={boardRef}
        onScroll={(event) => {
          leftAt = event.currentTarget.scrollLeft;
          follow();
        }}
        onKeyDown={(event) => {
          if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;

          const next = cardBeside(event.currentTarget, event.target, event.key);
          if (next === null) return;

          event.preventDefault();
          next.focus();
        }}
        className={cn("relative", BOARD_GRID, BOARD_OUTSET)}
      >
        {columns.map((column) => (
          <BoardColumn key={column.stage} column={column} campaignId={campaignId} menu={menu} />
        ))}

        <CloseOutZone idle={hasNothingActive(columns)} />
      </div>
    </div>
  );
}

/** The column whose left edge is nearest the board's, or the last once it can go no further. */
function columnAt(board: HTMLElement, count: number): number {
  if (board.scrollLeft > 0 && board.scrollLeft + board.clientWidth >= board.scrollWidth - 1) {
    return count - 1;
  }

  let nearest = 0;
  let distance = Infinity;
  for (const [index, column] of Array.from(board.children).slice(0, count).entries()) {
    const away = Math.abs((column as HTMLElement).offsetLeft - board.scrollLeft);
    if (away < distance) [nearest, distance] = [index, away];
  }

  return nearest;
}

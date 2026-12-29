"use client";

// Client-owned because the names above the columns have to follow them sideways.

import { useEffect, useRef } from "react";

import type { BoardColumn as Column } from "../board";

import { BoardColumn } from "./board-column";
import { CloseOutZone } from "./close-out-zone";
import { ColumnNames } from "./column-names";

export interface BoardColumnsProps {
  columns: Column[];
  campaignId: string | null;
  /** While a question about one of the cards is waiting to be answered. */
  inert: boolean;
}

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
 * The rail's track is **always in the layout**, whether or not a drag is
 * running, and that is the whole reason it is declared here rather than by the
 * zone itself. A track that appeared with the gesture would resize the four
 * columns at the moment a card is lifted - moving every drop target after
 * dnd-kit has measured it, under the pointer that is holding the card. Empty
 * whitespace is the cost of the columns standing still.
 */
export function BoardColumns({ columns, campaignId, inert }: BoardColumnsProps) {
  const namesRef = useRef<HTMLDivElement>(null);
  const boardRef = useRef<HTMLDivElement>(null);

  const alignNames = () => {
    if (namesRef.current === null || boardRef.current === null) return;
    namesRef.current.scrollLeft = boardRef.current.scrollLeft;
  };

  // Once by hand, because the board may have been scrolled before there was
  // anything here to hear about it.
  useEffect(alignNames, []);

  return (
    <div inert={inert} className="-mt-2 flex flex-1 flex-col max-lg:gap-2">
      <ColumnNames ref={namesRef} columns={columns} />

      {/* `relative` so that the columns' visually hidden text, which is absolutely
          placed, is clipped here with them instead of widening the page.

          `flex-1` because a column is a place to drop things, and with one card on
          the board it would otherwise end two lines under its heading. */}
      <div
        ref={boardRef}
        onScroll={alignNames}
        className="relative flex flex-1 gap-4 overflow-x-auto pb-2 lg:grid lg:grid-cols-[repeat(4,minmax(0,1fr))_6rem] lg:overflow-visible lg:pb-0"
      >
        {columns.map((column) => (
          <BoardColumn key={column.stage} column={column} campaignId={campaignId} />
        ))}

        <CloseOutZone />
      </div>
    </div>
  );
}

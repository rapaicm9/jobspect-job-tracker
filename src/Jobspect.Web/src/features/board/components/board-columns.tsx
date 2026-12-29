"use client";

// Client-owned because the names above the columns have to follow them sideways.

import { useEffect, useRef } from "react";

import { hasNothingActive, type BoardColumn as Column } from "../board";

import { BoardColumn } from "./board-column";
import type { CardMenuHandle } from "./card-menu";
import { CloseOutZone } from "./close-out-zone";
import { ColumnNames } from "./column-names";

export interface BoardColumnsProps {
  columns: Column[];
  campaignId: string | null;
  menu: CardMenuHandle;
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
 * The close-out area has a track of its own after them and is always in it. One that
 * appeared with the gesture would resize the four columns at the moment a card is
 * lifted, moving every drop target after dnd-kit has measured it. Where nothing can
 * be dragged there is nothing to drop there, and the columns have the room instead.
 */
export function BoardColumns({ columns, campaignId, menu }: BoardColumnsProps) {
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
    <div className="-mt-2 flex flex-1 flex-col max-lg:gap-2">
      <ColumnNames ref={namesRef} columns={columns} />

      {/* `relative` so that the columns' visually hidden text, which is absolutely
          placed, is clipped here with them instead of widening the page.

          `flex-1` because a column is a place to drop things, and with one card on
          the board it would otherwise end two lines under its heading. */}
      <div
        ref={boardRef}
        onScroll={alignNames}
        className="relative flex flex-1 gap-4 overflow-x-auto pb-2 lg:grid lg:grid-cols-[repeat(4,minmax(0,1fr))_6rem] lg:pointer-coarse:grid-cols-4 lg:overflow-visible lg:pb-0"
      >
        {columns.map((column) => (
          <BoardColumn key={column.stage} column={column} campaignId={campaignId} menu={menu} />
        ))}

        <CloseOutZone idle={hasNothingActive(columns)} />
      </div>
    </div>
  );
}

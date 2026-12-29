"use client";

// Client-owned because it is a drop target, and because whether a drag is live is
// state only the browser has.

import { pointerIntersection } from "@dnd-kit/collision";
import { useDragOperation, useDroppable } from "@dnd-kit/react";

import { ACTIVE_STAGES } from "@/lib/enums";
import { cn } from "@/lib/utils";

import { CLOSE_OUT_TARGET } from "../drag";

import { dropTargetClass } from "./drop-target";

/**
 * The second drop target, and it exists only while a card is in hand.
 *
 * Closing an application is a different kind of transition from advancing one,
 * so it gets a different gesture rather than four more columns - putting
 * Accepted, Rejected, Withdrawn and Ghosted along an axis that means order would
 * assert a sequence among them that does not exist (ADR 0001). One target at the
 * end of the pipeline asserts no such thing: it is where an application leaves
 * the board, and the picker is what chooses among the outcomes.
 *
 * It rides in a track the board reserves for it permanently, so appearing costs
 * the four columns no movement - see `board-columns.tsx` for why that matters
 * more than the whitespace it spends.
 *
 * Mounting into a running drag is supported rather than got away with: a
 * droppable's shape is derived reactively from the operation, so registering one
 * while a drag is initialized measures it and starts observing its position.
 */
export function CloseOutZone() {
  const { source } = useDragOperation();

  const { ref, isDropTarget } = useDroppable({
    id: CLOSE_OUT_TARGET,
    // Every live application can be closed on at least Rejected, Withdrawn or
    // Ghosted, so this takes a card from any column rather than a computed set.
    // Which outcomes it may be closed *on* is the picker's question.
    accept: [...ACTIVE_STAGES],
    // The rule the columns follow, for the reason given there.
    collisionDetector: pointerIntersection,
  });

  if (source == null) return null;

  return (
    <div
      ref={ref}
      className={cn(
        // Full height rather than a box at the top of the track, and that is a
        // requirement rather than a flourish: the keyboard rule reaches a target
        // sideways only when its box spans the height the lifted card is at, so
        // a short rail would be unreachable from a card near the bottom of a
        // long column.
        "w-24 shrink-0 p-1 text-center lg:w-auto lg:pt-3",
        dropTargetClass(true, isDropTarget),
      )}
    >
      {/* Level with the column names and held there with them. In the middle of the
          rail it was wherever the middle of the longest column happened to be. */}
      <div className="bg-inherit lg:sticky lg:top-0 lg:-mt-3 lg:pt-3">
        <p className="border-b border-border pb-2 text-sm font-semibold tracking-tight text-foreground max-lg:hidden">
          Close out
        </p>
        {/* The half of the label that is unique. The picker this opens is titled
            "Close out {role}", so the first two words cannot tell them apart - and
            a test looking for the target would find the dialog instead. */}
        <p className="pt-2 pb-3 text-xs text-muted-foreground">drop here</p>
      </div>
    </div>
  );
}

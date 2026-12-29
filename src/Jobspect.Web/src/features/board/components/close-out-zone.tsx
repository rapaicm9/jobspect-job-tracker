"use client";

// Client-owned because it is a drop target, and because whether a drag is live is
// state only the browser has.

import { pointerIntersection } from "@dnd-kit/collision";
import { useDragOperation, useDroppable } from "@dnd-kit/react";

import { ACTIVE_STAGES } from "@/lib/enums";
import { cn } from "@/lib/utils";

import { CLOSE_OUT_TARGET } from "../drag";

import { dropTargetClass, QUIET_IN_TARGET } from "./drop-target";

const HEADING_ID = "board-close-out";

export interface CloseOutZoneProps {
  /** With no card on the board there is nothing to say about dropping one. */
  idle: boolean;
}

/**
 * Where an application leaves the board.
 *
 * Closing an application is a different kind of transition from advancing one,
 * so it gets one place at the end rather than four more columns - putting
 * Accepted, Rejected, Withdrawn and Ghosted along an axis that means order would
 * assert a sequence among them that does not exist (ADR 0001). The picker is what
 * chooses among the outcomes.
 *
 * Always here, because most applications go straight to an outcome and a target
 * that only appeared mid-drag was one nobody could know about. Quieter than the
 * columns, because it holds nothing. Absent under a finger, which cannot drag
 * anything into it and has the menu on the card.
 */
export function CloseOutZone({ idle }: CloseOutZoneProps) {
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

  return (
    <section
      ref={ref}
      aria-labelledby={HEADING_ID}
      data-over={isDropTarget || undefined}
      className={cn(
        "w-24 shrink-0 p-1 text-center lg:w-auto lg:pt-3 pointer-coarse:hidden",
        dropTargetClass(source != null, isDropTarget),
      )}
    >
      {/* Level with the column names and held there with them. */}
      <div className="bg-inherit lg:sticky lg:top-0 lg:-mt-3 lg:pt-3">
        <h2
          id={HEADING_ID}
          className={cn(
            "border-b border-border pb-2 text-base font-semibold tracking-tight max-lg:sr-only",
            QUIET_IN_TARGET,
          )}
        >
          Close out
        </h2>
        {!idle && (
          <p className={cn("pt-2 pb-3 text-xs lg:pt-3", QUIET_IN_TARGET)}>
            Drop a card here, or use its menu.
          </p>
        )}
      </div>
    </section>
  );
}

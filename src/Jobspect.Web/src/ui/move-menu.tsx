"use client";

// Client-owned because every item in it does something.

import { isTerminalStage, type Stage, type UnknownStage } from "@/lib/enums";

import {
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from "./dropdown-menu";
import { OutcomeLabel } from "./outcome-label";
import { StageChip } from "./stage-chip";

export interface MoveMenuItemsProps {
  from: Stage | UnknownStage;
  advanceTo: readonly Stage[];
  closeAs: readonly Stage[];
  onMove: (to: Stage, event: { detail: number }) => void;
}

/**
 * Where an application can go from where it is, for the inside of a menu.
 *
 * Shared by the detail page and the board's cards, so that the same choice reads
 * the same in both.
 */
export function MoveMenuItems({ from, advanceTo, closeAs, onMove }: MoveMenuItemsProps) {
  return (
    <>
      {advanceTo.length > 0 && (
        <DropdownMenuGroup>
          {/* Direction-neutral on purpose. This group holds every active stage the
              pipeline allows, which is an advance, a step back or a reopen
              depending on where the application is - so a heading naming any one of
              them would be wrong above the other two. */}
          <DropdownMenuLabel>Move to</DropdownMenuLabel>
          {advanceTo.map((stage) => (
            <DropdownMenuItem
              key={stage}
              onClick={(event) => {
                onMove(stage, event);
              }}
            >
              <StageChip stage={stage} />
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
      )}

      {/* Closing is a different kind of move, so it is a group of its own. */}
      {advanceTo.length > 0 && closeAs.length > 0 && <DropdownMenuSeparator />}

      {closeAs.length > 0 && (
        <DropdownMenuGroup>
          <DropdownMenuLabel>Close out</DropdownMenuLabel>
          {closeAs.filter(isTerminalStage).map((outcome) => (
            <DropdownMenuItem
              key={outcome}
              onClick={(event) => {
                onMove(outcome, event);
              }}
            >
              <OutcomeLabel outcome={outcome} from={from} />
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
      )}
    </>
  );
}

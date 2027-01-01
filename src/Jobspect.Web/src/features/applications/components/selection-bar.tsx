"use client";

// Client-owned because it acts on rows that were picked in the browser.

import { ChevronDown } from "lucide-react";
import { useRef } from "react";

import { UNKNOWN_STAGE } from "@/lib/enums";
import { handFocusOn } from "@/lib/hand-focus-on";
import { Button } from "@/ui/button";
import { Checkbox } from "@/ui/checkbox";
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "@/ui/dropdown-menu";
import { MoveMenuItems } from "@/ui/move-menu";

import { CLOSE_SEVERAL_AS, MAX_SELECTED, type SeveralOutcome } from "../selection";

export interface SelectEveryProps {
  /** How many are picked, and how many could be. */
  selected: number;
  selectable: number;
  onSelectEvery: (isOn: boolean) => void;
  className?: string;
}

/** Beside the headings where there are any, and in the bar where there are not. */
export function SelectEvery({ selected, selectable, onSelectEvery, className }: SelectEveryProps) {
  const isEvery = selected > 0 && selected === Math.min(selectable, MAX_SELECTED);

  return (
    <Checkbox
      aria-label="Select every open application shown"
      checked={isEvery}
      indeterminate={selected > 0 && !isEvery}
      disabled={selectable === 0}
      className={className}
      onCheckedChange={() => {
        onSelectEvery(!isEvery);
      }}
    />
  );
}

export interface SelectionBarProps extends Omit<SelectEveryProps, "className"> {
  isClosing: boolean;
  onCloseOut: (outcome: SeveralOutcome) => void;
  onCancel: () => void;
  /** Where focus goes when this does. */
  returnFocus: () => HTMLElement | null;
}

/**
 * What can be done with the rows that are picked, where the message about it will be.
 *
 * Fixed to the screen, because the last row picked may be a long way from the first.
 */
export function SelectionBar({
  selected,
  selectable,
  onSelectEvery,
  isClosing,
  onCloseOut,
  onCancel,
  returnFocus,
}: SelectionBarProps) {
  // Saving can be over before the menu has given focus back to its button.
  const menu = useRef<HTMLDivElement>(null);

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-6 z-30 flex justify-center px-6 max-sm:bottom-[calc(var(--bottom-bar-height)+env(safe-area-inset-bottom)+0.75rem)] max-sm:px-3">
      <div
        ref={handFocusOn(returnFocus, menu)}
        role="group"
        aria-label="Selected applications"
        className="pointer-events-auto flex min-h-12 max-w-xl items-center gap-3 max-sm:gap-2 max-[23.25rem]:flex-wrap rounded-lg border border-border-strong bg-popover py-2 pr-2 pl-3 text-sm text-popover-foreground shadow-lg duration-(--duration-overlay) animate-in fade-in-0 slide-in-from-bottom-2"
      >
        <SelectEvery
          selected={selected}
          selectable={selectable}
          onSelectEvery={onSelectEvery}
          className="lg:hidden"
        />
        {/* As wide with nothing picked as with a few, or the buttons would move as the
            first row is. */}
        <p role="status" className="min-w-24 tabular-nums">
          {selected === 0 ? "None selected" : `${String(selected)} selected`}
          {selected === MAX_SELECTED && selectable > MAX_SELECTED && ", the most at once"}
        </p>

        <div className="ml-auto flex shrink-0 items-center gap-1">
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={selected === 0 || isClosing}
                  focusableWhenDisabled
                >
                  {isClosing ? "Closing out…" : "Close out as…"}
                  <ChevronDown aria-hidden="true" />
                </Button>
              }
            />
            <DropdownMenuContent
              ref={menu}
              side="top"
              // Clear of the bar as well as of the button in it.
              sideOffset={16}
              align="end"
              className="w-auto"
            >
              <MoveMenuItems
                from={UNKNOWN_STAGE}
                advanceTo={[]}
                closeAs={CLOSE_SEVERAL_AS}
                onMove={(to) => {
                  const outcome = CLOSE_SEVERAL_AS.find((each) => each === to);
                  if (outcome !== undefined) onCloseOut(outcome);
                }}
              />
            </DropdownMenuContent>
          </DropdownMenu>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={isClosing}
            focusableWhenDisabled
            onClick={onCancel}
          >
            Cancel
          </Button>
        </div>
      </div>
    </div>
  );
}

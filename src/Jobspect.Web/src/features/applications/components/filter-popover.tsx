"use client";

// Client-owned because a popover is open or it is not.

import { ListFilter } from "lucide-react";
import { useRef } from "react";

import { TERMINAL_STAGES } from "@/lib/enums";
import { handFocusOn } from "@/lib/hand-focus-on";
import { cn } from "@/lib/utils";
import { Button } from "@/ui/button";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@/ui/popover";

import type { CustomFieldDefinition } from "../custom-field-answers";
import { isNarrowed, NOT_NARROWED, outcomesOf, STAGES_SHOWN, toggled } from "../filters";

import { CustomFieldFilter } from "./custom-field-filter";
import type { ListFilters } from "./use-list-filters";

export interface FilterPopoverProps extends Omit<ListFilters, "isPending"> {
  /** Null when they could not be read. */
  definitions: readonly CustomFieldDefinition[] | null;
  canUseCustomFields: boolean;
}

/** The filters with no place on the list itself: how it ended, and the account's own fields. */
export function FilterPopover({
  filters,
  setFilters,
  definitions,
  canUseCustomFields,
}: FilterPopoverProps) {
  const outcomeControls = useRef<HTMLFieldSetElement>(null);
  const outcomes = outcomesOf(filters);
  const isOn = outcomes.length > 0 || (canUseCustomFields && filters.customFieldId !== null);

  return (
    <Popover>
      <PopoverTrigger
        render={
          <Button
            type="button"
            variant={isOn ? "secondary" : "ghost"}
            className={cn("max-sm:px-3", !isOn && "text-muted-foreground")}
          >
            <ListFilter aria-hidden="true" />
            <span className="max-sm:sr-only">Filter</span>
            {isOn && <span className="sr-only"> (on)</span>}
          </Button>
        }
      />

      <PopoverContent align="end" className="flex w-88 flex-col gap-4">
        <PopoverTitle className="sr-only">Filter</PopoverTitle>

        <fieldset ref={outcomeControls}>
          <legend className="font-medium">Outcome</legend>
          <div className="mt-2 flex flex-wrap gap-1">
            {TERMINAL_STAGES.map((outcome) => {
              const isPicked = outcomes.includes(outcome);

              return (
                <Button
                  key={outcome}
                  type="button"
                  size="sm"
                  variant={isPicked ? "secondary" : "ghost"}
                  className={cn("px-2", !isPicked && "text-muted-foreground")}
                  aria-pressed={isPicked}
                  onClick={() => {
                    const next = toggled(outcomes, outcome);

                    void setFilters({
                      // The last one taken out leaves the closed ones, which is what
                      // they were picked from.
                      stage: next.length === 0 ? [...STAGES_SHOWN.closed] : next,
                      lane: filters.lane,
                    });
                  }}
                >
                  {outcome}
                </Button>
              );
            })}
          </div>
        </fieldset>

        <CustomFieldFilter definitions={definitions} entitled={canUseCustomFields} />

        {isNarrowed(filters) && (
          <Button
            // It goes as soon as it has been pressed, there being nothing left to clear.
            ref={handFocusOn(() => outcomeControls.current?.querySelector("button"))}
            type="button"
            variant="outline"
            className="self-start"
            onClick={() => {
              void setFilters(NOT_NARROWED);
            }}
          >
            Clear filters
          </Button>
        )}
      </PopoverContent>
    </Popover>
  );
}

"use client";

// Client-owned because a popover is open or it is not.

import { ListFilter } from "lucide-react";

import { TERMINAL_STAGES } from "@/lib/enums";
import { cn } from "@/lib/utils";
import { Button } from "@/ui/button";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@/ui/popover";

import type { CustomFieldDefinition } from "../custom-field-answers";
import { isNarrowed, NOT_NARROWED, outcomesOf } from "../filters";

import { CustomFieldFilter } from "./custom-field-filter";
import type { ListFilters } from "./use-list-filters";

export interface FilterPopoverProps extends Omit<ListFilters, "isPending"> {
  onToggleOutcome: (outcome: string) => void;
  /** Null when they could not be read. */
  definitions: readonly CustomFieldDefinition[] | null;
  canUseCustomFields: boolean;
}

/** The filters with no place on the list itself: how it ended, and the account's own fields. */
export function FilterPopover({
  filters,
  setFilters,
  onToggleOutcome,
  definitions,
  canUseCustomFields,
}: FilterPopoverProps) {
  const outcomes = outcomesOf(filters);
  const isOn = outcomes.length > 0 || (canUseCustomFields && filters.customFieldId !== null);

  return (
    <Popover>
      <PopoverTrigger
        render={
          <Button
            type="button"
            variant={isOn ? "secondary" : "ghost"}
            data-filter-trigger
            className={cn("max-[24.375rem]:px-3", !isOn && "text-muted-foreground")}
          >
            <ListFilter aria-hidden="true" />
            {/* Two icons in a row look alike, so they lose the words last. */}
            <span className="max-[24.375rem]:sr-only">Filter</span>
            {isOn && <span className="sr-only"> (on)</span>}
          </Button>
        }
      />

      <PopoverContent align="end" className="flex w-88 flex-col gap-4">
        <PopoverTitle className="sr-only">Filter</PopoverTitle>

        <fieldset>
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
                    onToggleOutcome(outcome);
                  }}
                >
                  {outcome}
                </Button>
              );
            })}
          </div>
        </fieldset>

        <CustomFieldFilter
          filters={filters}
          setFilters={setFilters}
          definitions={definitions}
          entitled={canUseCustomFields}
        />

        {/* Always here, so that the first thing picked does not push the panel about. */}
        <Button
          type="button"
          variant="outline"
          className="self-start"
          disabled={!isNarrowed(filters)}
          focusableWhenDisabled
          onClick={() => {
            void setFilters(NOT_NARROWED);
          }}
        >
          Clear all
        </Button>
      </PopoverContent>
    </Popover>
  );
}

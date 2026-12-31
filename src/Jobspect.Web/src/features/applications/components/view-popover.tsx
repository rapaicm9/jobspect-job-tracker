"use client";

// Client-owned because a popover is open or it is not.

import { SlidersHorizontal } from "lucide-react";

import { Button } from "@/ui/button";
import { NativeSelect } from "@/ui/native-select";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@/ui/popover";

import { setViewPreferences } from "../actions/set-view-preferences";
import type { CustomFieldDefinition } from "../custom-field-answers";
import {
  NATURAL_DIRECTION,
  SORT_DIRECTIONS,
  SORT_KEYS,
  type SortDirection,
  type SortKey,
} from "../filters";
import {
  DENSITIES,
  DETAILS,
  type Density,
  type Detail,
  type ViewPreferences,
} from "../view-preferences";

import type { ListFilters } from "./use-list-filters";

const SORT_LABEL: Record<SortKey, string> = {
  nextDate: "Next date",
  appliedDate: "Date applied",
};

const DIRECTION_LABEL: Record<SortKey | "field", Record<SortDirection, string>> = {
  nextDate: { asc: "Soonest first", desc: "Latest first" },
  appliedDate: { asc: "Oldest first", desc: "Newest first" },
  // An answer is rarely a date, and neither pair says anything about a number.
  field: { asc: "Ascending", desc: "Descending" },
};

const DENSITY_LABEL: Record<Density, string> = {
  comfortable: "Comfortable",
  compact: "Compact",
};

const DETAIL_LABEL: Record<Detail, string> = {
  location: "Location",
  workMode: "Work mode",
  source: "Source",
};

export interface ViewPopoverProps extends Omit<ListFilters, "isPending"> {
  preferences: ViewPreferences;
  /** The account's own fields, or none when it may not sort by them. */
  definitions: readonly CustomFieldDefinition[];
}

function isSortKey(value: string): value is SortKey {
  return (SORT_KEYS as readonly string[]).includes(value);
}

/**
 * How the list is laid out.
 *
 * The order is here as well as in the column headings. A phone has no such headings,
 * and one of the account's own fields has no column.
 */
export function ViewPopover({ filters, setFilters, preferences, definitions }: ViewPopoverProps) {
  // Several choices have no order between them, and the API refuses one.
  const sortable = definitions.filter(({ type }) => type !== "MultiSelect");
  const directions = DIRECTION_LABEL[filters.sortCustomFieldId === null ? filters.sortBy : "field"];

  return (
    <Popover>
      <PopoverTrigger
        render={
          <Button type="button" variant="ghost" className="text-muted-foreground max-sm:px-3">
            <SlidersHorizontal aria-hidden="true" />
            <span className="max-sm:sr-only">View</span>
          </Button>
        }
      />

      <PopoverContent align="end" className="flex w-88 flex-col gap-4">
        <PopoverTitle className="sr-only">View</PopoverTitle>

        <fieldset>
          <legend className="font-medium">Sort by</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            <NativeSelect
              aria-label="Sort by"
              value={filters.sortCustomFieldId ?? filters.sortBy}
              onChange={({ target: { value } }) => {
                void setFilters(
                  isSortKey(value)
                    ? {
                        sortBy: value,
                        sortDirection: NATURAL_DIRECTION[value],
                        sortCustomFieldId: null,
                      }
                    : { sortCustomFieldId: value },
                );
              }}
            >
              {SORT_KEYS.map((key) => (
                <option key={key} value={key}>
                  {SORT_LABEL[key]}
                </option>
              ))}
              {sortable.length > 0 && (
                <optgroup label="Your fields">
                  {sortable.map(({ id, label }) => (
                    <option key={id} value={id}>
                      {label}
                    </option>
                  ))}
                </optgroup>
              )}
            </NativeSelect>

            <NativeSelect
              aria-label="Order"
              value={filters.sortDirection}
              onChange={({ target: { value } }) => {
                void setFilters({
                  sortDirection: SORT_DIRECTIONS.find((direction) => direction === value) ?? null,
                });
              }}
            >
              {SORT_DIRECTIONS.map((direction) => (
                <option key={direction} value={direction}>
                  {directions[direction]}
                </option>
              ))}
            </NativeSelect>
          </div>
        </fieldset>

        {/* Every control submits its own value, so a change is one press rather than a
            change and an Apply. */}
        <form action={setViewPreferences} className="contents">
          <fieldset>
            <legend className="font-medium">Row height</legend>
            <div className="mt-2 flex gap-1">
              {DENSITIES.map((density) => (
                <Choice
                  key={density}
                  name="density"
                  value={density}
                  isOn={preferences.density === density}
                >
                  {DENSITY_LABEL[density]}
                </Choice>
              ))}
            </div>
          </fieldset>

          <fieldset>
            <legend className="font-medium">Beside the company</legend>
            <div className="mt-2 flex flex-wrap gap-1">
              {DETAILS.map((detail) => (
                <Choice
                  key={detail}
                  name="toggleDetail"
                  value={detail}
                  isOn={preferences.shown.includes(detail)}
                >
                  {DETAIL_LABEL[detail]}
                </Choice>
              ))}
            </div>
          </fieldset>
        </form>
      </PopoverContent>
    </Popover>
  );
}

interface ChoiceProps {
  name: string;
  value: string;
  isOn: boolean;
  children: React.ReactNode;
}

function Choice({ name, value, isOn, children }: ChoiceProps) {
  return (
    <Button
      type="submit"
      name={name}
      value={value}
      size="sm"
      variant={isOn ? "secondary" : "ghost"}
      className={isOn ? undefined : "text-muted-foreground"}
      aria-pressed={isOn}
    >
      {children}
    </Button>
  );
}

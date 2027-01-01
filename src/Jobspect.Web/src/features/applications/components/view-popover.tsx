"use client";

// Client-owned because a popover is open or it is not.

import { SlidersHorizontal } from "lucide-react";
import { useOptimistic, useTransition } from "react";

import { cn } from "@/lib/utils";
import { Button } from "@/ui/button";
import { NativeSelect } from "@/ui/native-select";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@/ui/popover";
import { RadioChips } from "@/ui/radio-chips";

import { setViewPreferences } from "../actions/set-view-preferences";
import type { CustomFieldDefinition } from "../custom-field-answers";
import {
  DEFAULT_DIRECTION,
  DEFAULT_SORT,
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
const DENSITY_OPTIONS = DENSITIES.map((value) => ({ value, label: DENSITY_LABEL[value] }));

const DETAIL_LABEL: Record<Detail, string> = {
  location: "Location",
  workMode: "Work mode",
  source: "Source",
  pay: "Pay",
};

export interface ViewPopoverProps extends Omit<ListFilters, "isPending"> {
  preferences: ViewPreferences;
  /** The account's own fields. */
  definitions: readonly CustomFieldDefinition[];
  /** Sorting by them is paid. Reading the answers back never is. */
  canSortByFields: boolean;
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
export function ViewPopover({
  filters,
  setFilters,
  preferences,
  definitions,
  canSortByFields,
}: ViewPopoverProps) {
  // Several choices have no order between them, and the API refuses one.
  const sortable = canSortByFields ? definitions.filter(({ type }) => type !== "MultiSelect") : [];
  const showable = definitions.filter(({ type }) => type !== null);
  const sortField = definitions.find(({ id }) => id === filters.sortCustomFieldId);
  const isOn =
    filters.sortCustomFieldId !== null ||
    filters.sortBy !== DEFAULT_SORT ||
    filters.sortDirection !== DEFAULT_DIRECTION;

  const [, startSaving] = useTransition();
  const [density, setDensity] = useOptimistic(preferences.density);
  const directions = DIRECTION_LABEL[filters.sortCustomFieldId === null ? filters.sortBy : "field"];

  return (
    <Popover>
      <PopoverTrigger
        render={
          <Button
            type="button"
            variant={isOn ? "secondary" : "ghost"}
            className={cn("max-[24.375rem]:px-3", !isOn && "text-muted-foreground")}
          >
            <SlidersHorizontal aria-hidden="true" />
            {/* No column has an arrow for one of these, so the order is said here. */}
            <span className="max-w-60 truncate max-[24.375rem]:sr-only">
              View
              {sortField !== undefined && (
                <span className="max-sm:sr-only"> · by {sortField.label}</span>
              )}
            </span>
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

        <div>
          <p aria-hidden="true" className="font-medium">
            Row height
          </p>
          <RadioChips
            label="Row height"
            name="density"
            size="sm"
            className="mt-2"
            options={DENSITY_OPTIONS}
            value={density}
            onChange={(next) => {
              const chosen = new FormData();
              chosen.set("density", next);
              startSaving(async () => {
                setDensity(next);
                await setViewPreferences(chosen);
              });
            }}
          />
        </div>

        {/* Every control submits its own value, so a change is one press rather than a
            change and an Apply. */}
        <form action={setViewPreferences} className="contents">
          <fieldset>
            <legend className="font-medium">Also show</legend>
            <div className="mt-2 flex flex-wrap gap-1">
              {DETAILS.map((detail) => (
                <Choice
                  key={detail}
                  name="toggleDetail"
                  value={detail}
                  isOn={preferences.shown.includes(detail)}
                  // It has a column there, and nothing to switch on.
                  className={detail === "pay" ? "xl:hidden" : undefined}
                >
                  {DETAIL_LABEL[detail]}
                </Choice>
              ))}
              {showable.map(({ id, label, isArchived }) => (
                <Choice
                  key={id}
                  name="toggleField"
                  value={id}
                  isOn={preferences.fields.includes(id)}
                >
                  {isArchived ? `${label} (archived)` : label}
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
  className?: string;
  children: React.ReactNode;
}

function Choice({ name, value, isOn, className, children }: ChoiceProps) {
  return (
    <Button
      type="submit"
      name={name}
      value={value}
      size="sm"
      variant={isOn ? "secondary" : "ghost"}
      className={cn("max-w-full", !isOn && "text-muted-foreground", className)}
      aria-pressed={isOn}
    >
      <span className="truncate">{children}</span>
    </Button>
  );
}

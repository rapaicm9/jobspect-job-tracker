"use client";

// Client-owned because everything in it writes the URL.

import { Search } from "lucide-react";
import { debounce } from "nuqs";

import { cn } from "@/lib/utils";
import { Button } from "@/ui/button";
import { Input } from "@/ui/input";

import type { CustomFieldDefinition } from "../custom-field-answers";
import { MAX_QUERY_LENGTH, showOf, SHOWS, STAGES_SHOWN, type Show } from "../filters";
import type { ViewPreferences } from "../view-preferences";

import { FilterPopover } from "./filter-popover";
import type { ListFilters } from "./use-list-filters";
import { ViewPopover } from "./view-popover";

const SHOW_LABEL: Record<Show, string> = { all: "All", active: "Active", closed: "Closed" };

/** Long enough not to ask for every letter, and short enough to seem immediate. */
const TYPING_MS = 300;

export interface ListToolsProps extends Omit<ListFilters, "isPending"> {
  preferences: ViewPreferences;
  /** Null when they could not be read. */
  definitions: readonly CustomFieldDefinition[] | null;
  canUseCustomFields: boolean;
}

/**
 * One line of controls, quieter than the list under it. What is on is told from what is
 * off by the text as well as by the fill.
 *
 * On a phone it is two, and the last two controls lose their words.
 */
export function ListTools({
  filters,
  setFilters,
  preferences,
  definitions,
  canUseCustomFields,
}: ListToolsProps) {
  const shown = showOf(filters);

  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="relative w-full sm:w-70 sm:shrink">
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
        />
        <Input
          type="search"
          data-list-search
          aria-label="Search by role or company"
          placeholder="Role or company"
          autoComplete="off"
          maxLength={MAX_QUERY_LENGTH}
          className="pl-8"
          value={filters.query ?? ""}
          onChange={(event) => {
            void setFilters(
              { query: event.target.value || null },
              { limitUrlUpdates: debounce(TYPING_MS) },
            );
          }}
        />
      </div>

      <div role="group" aria-label="Show" className="flex gap-1">
        {SHOWS.map((show) => (
          <Button
            key={show}
            type="button"
            variant={shown === show ? "secondary" : "ghost"}
            // Tighter on the narrowest phones, so that the line has room for all five.
            className={cn("max-[23.25rem]:px-1.5", shown !== show && "text-muted-foreground")}
            aria-pressed={shown === show}
            onClick={() => {
              void setFilters({ stage: [...STAGES_SHOWN[show]], lane: filters.lane });
            }}
          >
            {SHOW_LABEL[show]}
          </Button>
        ))}
      </div>

      <div className="ml-auto flex gap-1">
        <FilterPopover
          filters={filters}
          setFilters={setFilters}
          definitions={definitions}
          canUseCustomFields={canUseCustomFields}
        />
        <ViewPopover
          filters={filters}
          setFilters={setFilters}
          preferences={preferences}
          definitions={canUseCustomFields ? (definitions ?? []) : []}
        />
      </div>
    </div>
  );
}

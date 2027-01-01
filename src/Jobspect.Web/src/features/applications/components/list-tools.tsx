"use client";

// Client-owned because everything in it writes the URL.

import { ChevronDown, Search, SquareCheck, X } from "lucide-react";
import { debounce } from "nuqs";
import { useEffect, useEffectEvent, useId, useRef, useState, useSyncExternalStore } from "react";
import { flushSync } from "react-dom";

import { TERMINAL_STAGES } from "@/lib/enums";
import { handFocusOn } from "@/lib/hand-focus-on";
import { shortcutHint } from "@/lib/shortcut";
import { cn } from "@/lib/utils";
import { Button } from "@/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/ui/dropdown-menu";
import { Input } from "@/ui/input";
import { RadioChips } from "@/ui/radio-chips";

import type { CustomFieldDefinition } from "../custom-field-answers";
import { fieldFilterName, SHOW_LABEL } from "../describe-filters";
import {
  isNarrowed,
  MAX_QUERY_LENGTH,
  NOT_NARROWED,
  outcomesOf,
  showOf,
  SHOWS,
  STAGES_SHOWN,
  toggled,
  type Show,
} from "../filters";
import type { ViewPreferences } from "../view-preferences";

import { FilterPopover } from "./filter-popover";
import { SEARCH_WIDTH } from "./list-layout";
import type { ListFilters } from "./use-list-filters";
import { ViewPopover } from "./view-popover";

const SHOW_OPTIONS = SHOWS.map((show) => ({ value: show, label: SHOW_LABEL[show] }));

/** Long enough not to ask for every letter, and short enough to seem immediate. */
const TYPING_MS = 300;

const subscribeToNothing = () => () => undefined;

export interface ListToolsProps extends Omit<ListFilters, "isPending"> {
  preferences: ViewPreferences;
  /** Null when they could not be read. */
  definitions: readonly CustomFieldDefinition[] | null;
  canUseCustomFields: boolean;
  isSelecting: boolean;
  onSelecting: (isSelecting: boolean) => void;
}

/**
 * One line of controls, quieter than the list under it. What is on is told from what is
 * off by the text as well as by the fill, and what a panel hides is named here while it
 * is on.
 *
 * On a phone it is still one. The search waits behind a button, and what to show is a
 * menu, so that the panels keep their words.
 */
export function ListTools({
  filters,
  setFilters,
  preferences,
  definitions,
  canUseCustomFields,
  isSelecting,
  onSelecting,
}: ListToolsProps) {
  const search = useRef<HTMLInputElement>(null);
  /** Whether the search being typed has had its own step for the browser's Back. */
  const hasStep = useRef(false);
  const shown = showOf(filters);
  const outcomes = outcomesOf(filters);
  const field = fieldFilterName(filters, definitions ?? []);

  /** What was on show before an outcome was picked from it, for when the last is taken out. */
  const showBefore = useRef<Show>("all");

  const toggleOutcome = (outcome: string) => {
    if (outcomes.length === 0 && shown !== null) showBefore.current = shown;
    const next = toggled(outcomes, outcome);

    void setFilters({
      stage: next.length === 0 ? [...STAGES_SHOWN[showBefore.current]] : next,
      lane: filters.lane,
    });
  };

  const searchId = useId();
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  // Never put away with something in it, or the list would be narrowed by nothing in sight.
  const isSearchShown = isSearchOpen || filters.query !== null;

  const openSearch = () => {
    // At once, because a phone brings its keyboard up only for a field that takes focus
    // in the press itself, and one that is put away cannot take it.
    flushSync(() => {
      setIsSearchOpen(true);
    });
    search.current?.focus();
    search.current?.select();
  };

  const show = (next: Show) => {
    void setFilters({ stage: [...STAGES_SHOWN[next]], lane: filters.lane });
  };

  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (!(event.metaKey || event.ctrlKey) || event.key !== "/") return;
    // Whatever is open over the page has the keyboard until it is closed.
    if (document.querySelector("[role=dialog], [role=menu]") !== null) return;

    event.preventDefault();
    openSearch();
  });
  useEffect(() => {
    const listener = (event: KeyboardEvent) => {
      onKeyDown(event);
    };
    window.addEventListener("keydown", listener);
    return () => {
      window.removeEventListener("keydown", listener);
    };
  }, []);

  // With a modifier, like the other shortcuts here. A bare key goes off under anybody
  // who is dictating, or whose hand slips.
  const hint = useSyncExternalStore(
    subscribeToNothing,
    () => shortcutHint("/"),
    () => "",
  );

  return (
    <div className="flex flex-wrap items-center gap-2">
      <div
        id={searchId}
        className={cn("relative sm:shrink", SEARCH_WIDTH, !isSearchShown && "max-sm:hidden")}
      >
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
        />
        <Input
          ref={search}
          type="search"
          data-list-search
          aria-label="Search by role or company"
          placeholder="Search role or company"
          autoComplete="off"
          maxLength={MAX_QUERY_LENGTH}
          className="pl-8"
          value={filters.query ?? ""}
          onChange={(event) => {
            const query = event.target.value || null;
            if (filters.query === null) hasStep.current = false;

            // One step back for a whole search and not for every letter of it. Only the
            // last of several letters is acted on, so each asks for the step until one
            // has been.
            void setFilters(
              { query },
              {
                history: hasStep.current ? "replace" : "push",
                limitUrlUpdates: debounce(TYPING_MS),
              },
            ).then(() => {
              hasStep.current = true;
            });
          }}
        />
        {filters.query === null && hint !== "" && (
          <kbd
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 bg-background pl-1 font-sans text-xs text-muted-foreground max-md:hidden dark:bg-transparent pointer-coarse:hidden"
          >
            {hint}
          </kbd>
        )}
      </div>

      <Button
        type="button"
        variant={isSearchShown ? "secondary" : "ghost"}
        size="icon"
        data-search-toggle
        // The header has a search of its own, over everything.
        aria-label="Search this list"
        aria-expanded={isSearchShown}
        aria-controls={searchId}
        className={cn("sm:hidden", !isSearchShown && "text-muted-foreground")}
        onClick={() => {
          if (isSearchShown && filters.query === null) setIsSearchOpen(false);
          else openSearch();
        }}
      >
        <Search aria-hidden="true" />
      </Button>

      <RadioChips
        label="Show"
        name="show"
        className="max-sm:hidden"
        options={SHOW_OPTIONS}
        value={shown}
        onChange={show}
      />
      <ShowMenu value={shown} onChange={show} />

      {isNarrowed(filters) && (
        <div
          role="group"
          aria-label="Filters that are on"
          // Beside the rest where there is room, and under it everywhere else.
          className="flex min-w-0 flex-wrap items-center gap-1 max-xl:order-last max-xl:basis-full xl:flex-1"
        >
          {TERMINAL_STAGES.filter((outcome) => outcomes.includes(outcome)).map((outcome) => (
            <FilterChip
              key={outcome}
              label={outcome}
              onRemove={() => {
                toggleOutcome(outcome);
              }}
            />
          ))}
          {field !== null && (
            <FilterChip
              label={field}
              onRemove={() => {
                void setFilters({ customFieldId: null, customFieldValue: null });
              }}
            />
          )}
          <Button
            ref={handFocusOn((byKeyboard) => (byKeyboard ? searchControl() : null))}
            type="button"
            variant="ghost"
            size="sm"
            className="text-muted-foreground"
            onClick={() => {
              void setFilters(NOT_NARROWED);
            }}
          >
            Clear all
          </Button>
        </div>
      )}

      <div className="ml-auto flex gap-1">
        <Button
          type="button"
          variant={isSelecting ? "secondary" : "ghost"}
          data-select-toggle
          aria-pressed={isSelecting}
          className={cn("max-md:px-3", !isSelecting && "text-muted-foreground")}
          onClick={() => {
            onSelecting(!isSelecting);
          }}
        >
          <SquareCheck aria-hidden="true" />
          <span className="max-md:sr-only">Select</span>
        </Button>
        <FilterPopover
          filters={filters}
          setFilters={setFilters}
          onToggleOutcome={toggleOutcome}
          definitions={definitions}
          canUseCustomFields={canUseCustomFields}
        />
        <ViewPopover
          filters={filters}
          setFilters={setFilters}
          preferences={preferences}
          definitions={definitions ?? []}
          canSortByFields={canUseCustomFields}
        />
      </div>
    </div>
  );
}

/** What starts picking rows, and ends it. */
export function selectToggle(): HTMLElement | null {
  return document.querySelector<HTMLElement>("[data-select-toggle]");
}

/** The search, or what opens it where it is put away. */
export function searchControl(): HTMLElement | null {
  const field = document.querySelector<HTMLElement>("[data-list-search]");

  return field?.checkVisibility() === true
    ? field
    : document.querySelector<HTMLElement>("[data-search-toggle]");
}

interface ShowMenuProps {
  /** Null for a mix that only a link can ask for. */
  value: Show | null;
  onChange: (show: Show) => void;
}

/** The same choice as the radios, for where there is no room to have all three out. */
function ShowMenu({ value, onChange }: ShowMenuProps) {
  const label = value === null ? "Some" : SHOW_LABEL[value];

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            type="button"
            variant={value === "all" ? "ghost" : "secondary"}
            aria-label={`Show: ${label}`}
            className={cn("gap-1 sm:hidden", value === "all" && "text-muted-foreground")}
          >
            {label}
            <ChevronDown aria-hidden="true" />
          </Button>
        }
      />
      <DropdownMenuContent className="w-auto">
        <DropdownMenuRadioGroup
          aria-label="Show"
          value={value ?? ""}
          onValueChange={(next: Show) => {
            onChange(next);
          }}
        >
          {SHOW_OPTIONS.map((option) => (
            <DropdownMenuRadioItem
              key={option.value}
              value={option.value}
              closeOnClick
              className="min-h-(--target-min)"
            >
              {option.label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** To what is left of the filters, and failing that to where they are picked. */
function afterRemoval(): HTMLElement | null {
  return (
    document.querySelector<HTMLElement>("[data-filter-chip]") ??
    document.querySelector<HTMLElement>("[data-filter-trigger]")
  );
}

interface FilterChipProps {
  label: string;
  onRemove: () => void;
}

/** A filter out of one of the panels, by name, and the way to take it out again. */
function FilterChip({ label, onRemove }: FilterChipProps) {
  return (
    <Button
      ref={handFocusOn(afterRemoval)}
      type="button"
      variant="secondary"
      size="sm"
      data-filter-chip
      aria-label={`Remove ${label}`}
      className="max-w-full min-w-0 gap-1.5 pr-1.5"
      onClick={onRemove}
    >
      <span className="truncate">{label}</span>
      <X aria-hidden="true" />
    </Button>
  );
}

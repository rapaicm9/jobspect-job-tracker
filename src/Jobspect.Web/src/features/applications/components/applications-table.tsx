"use client";

// Client-owned because its headings write the URL and its rows come from a client cache.

import { ArrowDown, ArrowUp, ChevronsUpDown } from "lucide-react";
import { useId, useState } from "react";

import { formatDaysAgo, formatShortDate } from "@/lib/dates";
import { ACTIVE_STAGES, isActiveStage } from "@/lib/enums";
import { formatMoney, formatMoneyInBrief } from "@/lib/money";
import { handFocusOn } from "@/lib/hand-focus-on";
import { cn } from "@/lib/utils";
import { Checkbox } from "@/ui/checkbox";
import { DateNote } from "@/ui/date-note";
import { StageMark } from "@/ui/stage-mark";

import { answersInBrief, type CustomFieldDefinition } from "../custom-field-answers";
import { NATURAL_DIRECTION, toggled, type SortKey } from "../filters";
import { nextDateOf, type Reading } from "../next-date";
import { ROW_LINK, rowBeside, rowLink } from "../row-keyboard";
import { canSelect } from "../selection";
import { describeRow, type ApplicationRow } from "../to-application-row";
import type { Density, Detail } from "../view-preferences";

import { ApplicationLink } from "./application-link";
import { HEADING_ROW, LANE_INSET, LIST_ROW } from "./list-layout";
import { RowMenuButton, type RowMenuHandle } from "./row-menu";
import { SelectEvery } from "./selection-bar";
import { StageLanes } from "./stage-lanes";
import type { ListFilters } from "./use-list-filters";

const HEADING =
  "-mx-1.5 inline-flex h-8 min-h-(--target-min) items-center gap-1 rounded-lg px-1.5 text-sm font-medium outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-focus-ring";

const KEYS = "Arrow keys go from row to row, and Right to its menu.";
const SELECTING_KEYS = "Arrow keys go from row to row, and Space selects one.";

/** Held to the word before it, so that no line of them starts with a dot. */
const BETWEEN = "\u00a0· ";

/** All of the role for as long as there is room, and the caption in what is left. */
const ONE_LINE_ROLE = "lg:max-w-full lg:shrink-0 lg:truncate";

/** What picking rows needs of them, while that is going on. */
export interface Selecting {
  ids: ReadonlySet<string>;
  onSelect: (pressed: { id: string; isOn: boolean; isRange: boolean }) => void;
  onSelectEvery: (isOn: boolean) => void;
}

export interface ApplicationsTableProps extends ListFilters {
  rows: ApplicationRow[];
  density: Density;
  /** What each row says after the company. */
  details: readonly Detail[];
  /** What the account's own fields are called, for the answers a row brings. */
  definitions: readonly CustomFieldDefinition[];
  /** By id, and empty unless more than one campaign may be in the list. */
  campaignNames: ReadonlyMap<string, string>;
  reading: Reading;
  menu: RowMenuHandle;
  /** The rows a move is still being saved for. */
  movingIds: ReadonlySet<string>;
  /** Null when a row is something to open and not something to pick. */
  selecting: Selecting | null;
  /** As one is opened, which is when the list is about to be left. */
  onOpen: (rowId: string) => void;
}

/**
 * The list, at every width.
 *
 * One table and not a table and a set of cards: the lanes have to line up with each
 * other whatever the screen, and on a phone they do it under the role instead of beside
 * it. The roles are stated because a row laid out as a grid is no longer a row to every
 * browser.
 */
export function ApplicationsTable({
  rows,
  density,
  details,
  definitions,
  campaignNames,
  reading,
  menu,
  movingIds,
  selecting,
  onOpen,
  filters,
  setFilters,
  isPending,
}: ApplicationsTableProps) {
  const sortedBy = filters.sortCustomFieldId === null ? filters.sortBy : null;

  const keysId = useId();
  /** The row the keyboard was last on, or the first once that one is not here. */
  const [lastOn, setLastOn] = useState<string | null>(null);
  const stops = selecting === null ? rows : rows.filter(canSelect);
  const stop = stops.some(({ id }) => id === lastOn) ? lastOn : stops[0]?.id;

  /** Beside its column where there is one, and read out where the cells have no heading. */
  const sortHeading = (key: SortKey, label: string, withoutColumn: "sr-only" | "hidden") => {
    const isOn = sortedBy === key;
    const Arrow = filters.sortDirection === "asc" ? ArrowUp : ArrowDown;

    return (
      <th
        role="columnheader"
        scope="col"
        aria-sort={
          isOn ? (filters.sortDirection === "asc" ? "ascending" : "descending") : undefined
        }
        className={cn("text-left", withoutColumn === "hidden" ? "max-lg:hidden" : "max-lg:sr-only")}
      >
        {/* Not on a phone, where the heading is only for a screen reader and sorting is
            in the View menu. */}
        <span className="lg:hidden">{label}</span>
        <button
          type="button"
          className={cn(HEADING, "max-lg:hidden")}
          onClick={() => {
            void setFilters({
              sortBy: key,
              sortCustomFieldId: null,
              sortDirection: isOn
                ? filters.sortDirection === "asc"
                  ? "desc"
                  : "asc"
                : NATURAL_DIRECTION[key],
            });
          }}
        >
          {label}
          {/* Told from the headings that do nothing even when it is not the one in use. */}
          {isOn ? (
            <Arrow aria-hidden="true" className="size-4" />
          ) : (
            <ChevronsUpDown aria-hidden="true" className="size-3.5 text-muted-foreground" />
          )}
        </button>
      </th>
    );
  };

  return (
    <table
      id="applications-list"
      role="table"
      aria-label="Applications"
      aria-describedby={keysId}
      aria-busy={isPending}
      className={cn("block w-full text-sm", LANE_INSET, isPending && "opacity-60")}
    >
      <thead role="rowgroup" className="sticky top-0 z-10 block bg-background">
        <tr role="row" className={cn(LIST_ROW, HEADING_ROW)}>
          <th
            role="columnheader"
            scope="col"
            className="text-left font-medium text-muted-foreground max-lg:sr-only"
          >
            {selecting !== null && (
              <SelectEvery
                selected={selecting.ids.size}
                selectable={stops.length}
                onSelectEvery={selecting.onSelectEvery}
                className="mr-3 inline-flex align-[-0.1875rem] max-lg:hidden"
              />
            )}
            Role
            {/* Nothing else says that the arrows work here, and it is only of use to
                whoever has the keyboard on a row. On one line, or the headings move. */}
            <span id={keysId} hidden>
              {selecting === null ? KEYS : SELECTING_KEYS}
            </span>
            <span
              aria-hidden="true"
              className="ml-3 hidden text-xs font-normal whitespace-nowrap [main:has([data-row-link]:focus-visible)_&]:inline"
            >
              {selecting === null
                ? "Up, Down, or Right for its menu"
                : "Up, Down, or Space to select"}
            </span>
          </th>

          <th
            role="columnheader"
            scope="col"
            aria-label="Stage"
            className="font-normal max-lg:col-span-full"
          >
            <div role="group" aria-label="Filter by stage" className="grid grid-cols-4">
              {ACTIVE_STAGES.map((stage) => {
                const isOn = filters.lane.includes(stage);

                return (
                  <button
                    key={stage}
                    type="button"
                    aria-pressed={isOn}
                    // A date column is called something close to the first of these.
                    aria-label={`Show only ${stage}`}
                    className={cn(
                      "mr-1 flex h-8 min-h-(--target-min) min-w-0 items-center gap-1.25 rounded-lg border border-input pl-[calc(var(--lane-inset)-1px)] text-xs font-semibold text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-focus-ring max-[23.25rem]:text-[0.6875rem] lg:text-sm xl:mr-2 xl:gap-2",
                      isOn ? "bg-secondary" : "hover:bg-muted",
                    )}
                    onClick={() => {
                      void setFilters({
                        stage: filters.stage,
                        lane: toggled(filters.lane, stage),
                      });
                    }}
                  >
                    {/* The narrowest phones have room for the name alone. */}
                    <StageMark stage={stage} className="shrink-0 max-[23.25rem]:hidden" />
                    {stage}
                  </button>
                );
              })}
            </div>
          </th>

          {sortHeading("nextDate", "Next date", "sr-only")}
          {sortHeading("appliedDate", "Date applied", "hidden")}

          <th
            role="columnheader"
            scope="col"
            className="text-right font-medium text-muted-foreground max-xl:hidden"
          >
            Pay
          </th>
          <th role="columnheader" scope="col" className="max-lg:sr-only">
            <span className="sr-only">Actions</span>
          </th>
        </tr>
      </thead>

      <tbody
        role="rowgroup"
        // Shift picks a range here, and would pick out the words of it as well.
        className={cn("block", selecting !== null && "select-none")}
        onKeyDown={(event) => {
          if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;

          const next = rowBeside(event.currentTarget, event.target, event.key);
          if (next === null) return;

          event.preventDefault();
          next.focus();
        }}
      >
        {rows.map((row) => (
          <Row
            key={row.id}
            row={row}
            isCompact={density === "compact"}
            details={details}
            definitions={definitions}
            campaignName={campaignNames.get(row.campaignId) ?? null}
            reading={reading}
            menu={menu}
            isMoving={movingIds.has(row.id)}
            selecting={selecting}
            isStop={stop === row.id}
            onFocus={() => {
              setLastOn(row.id);
            }}
            onOpen={onOpen}
          />
        ))}
      </tbody>
    </table>
  );
}

interface RowProps {
  row: ApplicationRow;
  isCompact: boolean;
  details: readonly Detail[];
  definitions: readonly CustomFieldDefinition[];
  campaignName: string | null;
  reading: Reading;
  menu: RowMenuHandle;
  isMoving: boolean;
  selecting: Selecting | null;
  /** Whether Tab stops here. The arrow keys reach the others. */
  isStop: boolean;
  onFocus: () => void;
  onOpen: (rowId: string) => void;
}

/**
 * One application: a link from edge to edge with a menu on top of it, as a card on the
 * board is. It reads as the role and is named for the role and the company, which is what
 * tells it from the next one.
 *
 * While rows are being picked it is a box to tick from edge to edge instead, and one that
 * is closed is neither: opening it would lose what had been picked.
 */
function Row({
  row,
  isCompact,
  details,
  definitions,
  campaignName,
  reading,
  menu,
  isMoving,
  selecting,
  isStop,
  onFocus,
  onOpen,
}: RowProps) {
  const isOpen = isActiveStage(row.stage) || row.stage === "Unknown";
  const next = nextDateOf(row, reading);
  const appliedOn = formatShortDate(row.appliedDate, reading.today);
  const age = formatDaysAgo(row.appliedDate, reading.today);
  // A day still to come has no age, and is said as the day it is.
  const applied = age ?? appliedOn;
  const about = [
    row.companyName,
    campaignName,
    ...details.map((detail) => (detail === "pay" ? null : row[detail])),
    ...answersInBrief(row.customFields, definitions),
  ].filter((each) => each !== null);
  const paySaid = details.includes("pay") ? formatMoney(row.compensation) : null;
  const isSelected = selecting?.ids.has(row.id) ?? false;

  return (
    <tr
      role="row"
      aria-busy={isMoving}
      onFocus={onFocus}
      className={cn(
        LIST_ROW,
        // Lighter than the page in light and not darker, or the quiet half of the row falls
        // short of 4.5:1 under the pointer.
        "relative border-b border-border transition-colors hover:bg-card dark:hover:bg-muted/30",
        // In dark that is all but the fill of the first two chips, so they get an edge.
        "dark:hover:[&_[data-slot=stage-chip]]:inset-ring-1 dark:hover:[&_[data-slot=stage-chip]]:inset-ring-current/25",
        isSelected &&
          "bg-card dark:bg-muted/30 dark:[&_[data-slot=stage-chip]]:inset-ring-1 dark:[&_[data-slot=stage-chip]]:inset-ring-current/25",
        isCompact
          ? "min-h-(--row-height-compact) max-lg:gap-y-0.5 max-lg:py-1.5"
          : // With its divider, or one with no caption would be shorter by that.
            "min-h-[calc(var(--row-height-comfortable)+1px)] max-lg:gap-y-1.5 max-lg:py-2.5",
        isMoving && "opacity-60",
      )}
    >
      <th role="rowheader" scope="row" className="flex min-w-0 text-left font-normal lg:py-1">
        {selecting !== null && (
          <span className="flex w-6 shrink-0 pt-0.5 lg:w-7">
            {canSelect(row) && (
              <Checkbox
                // Back to being a link as soon as the picking is over.
                ref={handFocusOn(() => rowLink(row.id))}
                {...{ [ROW_LINK]: row.id }}
                tabIndex={isStop ? 0 : -1}
                aria-label={describeRow(row)}
                checked={isSelected}
                disabled={isMoving}
                onCheckedChange={(isOn, { event }) => {
                  selecting.onSelect({
                    id: row.id,
                    isOn,
                    isRange: event instanceof MouseEvent && event.shiftKey,
                  });
                }}
                // Over the whole row, as the link is, and no longer placed by the box.
                className="static scroll-mt-14 scroll-mb-24 cursor-pointer after:inset-0 after:z-1 after:rounded-lg focus-visible:ring-0 focus-visible:after:ring-3 focus-visible:after:ring-focus-ring focus-visible:after:ring-inset pointer-coarse:after:inset-0"
              />
            )}
          </span>
        )}
        {/* Compact is one line where there is a column for it, whatever is on it. Rows that
            wrapped were taller than the comfortable ones. */}
        <div
          className={cn(
            "min-w-0 flex-1",
            isCompact && "flex flex-wrap items-baseline gap-x-2 lg:flex-nowrap",
          )}
        >
          {selecting !== null ? (
            <span
              className={cn(
                "wrap-anywhere",
                isCompact && ONE_LINE_ROLE,
                isOpen ? "font-medium text-foreground" : "text-muted-foreground",
              )}
            >
              {row.role}
            </span>
          ) : (
            <ApplicationLink
              id={row.id}
              {...{ [ROW_LINK]: row.id }}
              tabIndex={isStop ? 0 : -1}
              // With the company, because a list of links has one role in it many times over.
              aria-label={describeRow(row)}
              onClick={() => {
                onOpen(row.id);
              }}
              className={cn(
                "scroll-mt-14 scroll-mb-24 wrap-anywhere underline-offset-4 outline-none after:absolute after:inset-0 after:z-1 after:rounded-lg hover:underline focus-visible:after:ring-3 focus-visible:after:ring-focus-ring focus-visible:after:ring-inset",
                isCompact && ONE_LINE_ROLE,
                isOpen ? "font-medium text-foreground" : "text-muted-foreground",
              )}
            >
              {row.role}
            </ApplicationLink>
          )}
          {(about.length > 0 || paySaid !== null) && (
            <p
              className={cn(
                "text-xs text-muted-foreground",
                isCompact ? "max-w-full min-w-0 truncate" : "text-pretty wrap-anywhere",
              )}
            >
              {about.join(BETWEEN)}
              {/* Where it has a column, that is where it is. */}
              {paySaid !== null && (
                <span className="tabular-nums xl:hidden">
                  {about.length > 0 && BETWEEN}
                  {paySaid}
                </span>
              )}
            </p>
          )}
        </div>
      </th>

      <td role="cell" className="self-stretch max-lg:order-last max-lg:col-span-full max-lg:h-6">
        <StageLanes stage={row.stage} pipelineStage={row.pipelineStage} />
      </td>

      <td
        role="cell"
        className="text-muted-foreground max-lg:max-w-40 max-lg:self-start max-lg:text-right"
      >
        {next !== null ? (
          // The size of the dates around it, or the nearest would be the smallest.
          <DateNote note={next} chipClassName="h-6 text-sm" />
        ) : (
          // A phone has no column for this, and a row with nothing ahead has room. Where there
          // is a column it stays empty, which says as much as a mark for it would.
          applied !== null && <span className="lg:hidden">Applied {applied}</span>
        )}
      </td>

      <td role="cell" className="whitespace-nowrap text-muted-foreground max-lg:hidden">
        {applied !== null && (
          <time dateTime={row.appliedDate}>
            {age !== null && <span className="max-[90rem]:hidden">{appliedOn} · </span>}
            {applied}
          </time>
        )}
      </td>

      <td
        role="cell"
        className={cn(
          "text-right tabular-nums max-xl:hidden",
          isOpen ? "text-foreground" : "text-muted-foreground",
        )}
      >
        {formatMoneyInBrief(row.compensation)}
      </td>

      {/* Beside the first line of the role, with its dots at the edge of the row. Bigger
          than either under a finger, so it is let out over the padding. */}
      <td
        role="cell"
        className={cn(
          "flex justify-end",
          selecting === null &&
            "max-lg:-mx-1.5 max-lg:-my-1 max-lg:self-start max-lg:pointer-coarse:-my-3 max-lg:pointer-coarse:-mr-3.5 max-lg:pointer-coarse:-ml-1.5",
        )}
      >
        {/* On a phone the box takes the room this had, so that no role needs another line. */}
        {selecting === null && <RowMenuButton row={row} menu={menu} isStop={isStop} />}
      </td>
    </tr>
  );
}

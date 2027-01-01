/**
 * The list's shape, for the list and for what stands in for it while it loads.
 *
 * Shared so that the two cannot come apart, and plain strings so that a loading screen
 * can have them without a component coming too.
 */

/**
 * One row, and the headings over it.
 *
 * Under `lg` the lanes go beneath the role and the date, across the whole width. From
 * there up everything is a column, the lanes taking what the role can spare, and what
 * it pays arrives at `xl`.
 */
export const LIST_ROW =
  "grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-2 lg:grid-cols-[minmax(0,1fr)_25rem_9rem_6.5rem_1.75rem] lg:gap-x-4 xl:grid-cols-[minmax(0,1fr)_30rem_10rem_6.5rem_5.5rem_1.75rem] min-[90rem]:grid-cols-[minmax(0,1fr)_32.5rem_11rem_10.5rem_5.5rem_1.75rem] min-[90rem]:gap-x-5";

/** The search, as wide as leaves the rest of the tools on its line. */
export const SEARCH_WIDTH = "w-full sm:w-54 md:w-64 lg:w-70";

/** How far into a lane its name, its chip and the start of a line all sit. */
export const LANE_INSET = "[--lane-inset:0.25rem] lg:[--lane-inset:0.625rem]";

export const HEADING_ROW = "h-11 border-b border-border";

/**
 * The page's own parts, closer together where the list would otherwise start too low. On
 * a short screen the title, what is next and the way to add one share a line.
 */
export const PAGE =
  "flex flex-col gap-6 tight:gap-4 short:grid short:grid-cols-[auto_minmax(0,1fr)_auto] short:content-start short:items-start short:*:col-span-full";
export const PAGE_HEADER = "flex items-center justify-between gap-4 short:contents";
export const PAGE_TITLE =
  "short:col-start-1 short:row-start-1 short:flex short:min-h-11 short:items-center";
export const PAGE_ACTION =
  "short:col-start-3 short:row-start-1 short:flex short:min-h-11 short:items-center";
/** Important, because the page gives each of its parts a whole line. */
export const PAGE_BESIDE_TITLE = "short:col-span-1! short:col-start-2! short:row-start-1";

/** The line that names the strip over the list. Said and not shown where room is short. */
export const COMING_UP_HEADING = "mb-2 flex h-5 items-center tight:sr-only";

/**
 * How tall the strip is, whatever is in it: a date, and two lines of what it is for, or
 * one where there is the width for it. Where room is short it is all on one.
 */
export const COMING_UP_HEIGHT = "min-h-25 xl:min-h-20 tight:min-h-11";

/** By how many dates there are. The first gets the most of the row, or all of it. */
export const COMING_UP_COLUMNS: Record<number, string> = {
  1: "grid-cols-1",
  2: "grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] tight:grid-cols-1",
  3: "grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)_minmax(0,1fr)] tight:grid-cols-1",
};

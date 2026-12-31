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
  "grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-2 lg:grid-cols-[minmax(0,1fr)_25rem_9rem_5.75rem_1.75rem] lg:gap-x-4 xl:grid-cols-[minmax(0,1fr)_30rem_10rem_6.5rem_5.5rem_1.75rem] min-[90rem]:grid-cols-[minmax(0,1fr)_35rem_11rem_6.5rem_5.5rem_1.75rem] min-[90rem]:gap-x-5";

/** How far into a lane its name, its chip and the start of a line all sit. */
export const LANE_INSET = "[--lane-inset:0.25rem] lg:[--lane-inset:0.625rem]";

export const HEADING_ROW = "h-11 border-b border-border";

/** The strip over the list: the first date gets the most of it. */
export const COMING_UP = "grid gap-x-6 md:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)_minmax(0,1fr)]";

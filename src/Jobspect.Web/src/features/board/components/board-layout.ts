/**
 * The board's shape, for the board and for what stands in for it while it loads.
 *
 * Shared so that the two cannot come apart. One that was near enough had the columns
 * move sideways as the cards arrived.
 */

/**
 * The title and the buttons on one line, and the sentence under both.
 *
 * Under both rather than beside the buttons, because how wide those are depends on how
 * many applications are closed. Sharing a line with them, the sentence took one line or
 * two by that and by the font, and the columns moved down by the difference.
 */
export const BOARD_HEADER =
  "flex flex-wrap items-start justify-between gap-x-4 gap-y-2 max-sm:items-center";

/** Four columns and the close-out track, or below `lg` a row that scrolls. */
export const BOARD_GRID =
  "flex flex-1 gap-4 overflow-x-auto pb-2 lg:grid lg:grid-cols-[repeat(4,minmax(0,1fr))_6rem] lg:pointer-coarse:grid-cols-4 lg:overflow-visible lg:pb-0";

/**
 * Out by a column's own border and padding, so that what is in the first one begins
 * where the page's title does.
 */
export const BOARD_OUTSET = "-mx-1.25";

/** Never the whole width of the screen: the edge of the next one is what says there is one. */
export const COLUMN_WIDTH =
  "w-72 max-w-[calc(100%-2.5rem)] shrink-0 lg:w-auto lg:max-w-none lg:shrink";

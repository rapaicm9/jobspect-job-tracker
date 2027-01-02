/**
 * Every figure on this screen that can be absent arrives here as null and leaves
 * as null. A caller has to decide what to say about it, which is the point: a
 * default in here would turn "nothing recorded" into a number somebody believes.
 */

/** A part of a whole, or null when there is no whole to be part of. */
export function shareOf(count: number, total: number): number | null {
  return total > 0 ? count / total : null;
}

/** Out of fewer than this, one more reply moves a percentage by ten points or more. */
export const FEWEST_FOR_A_SHARE = 10;

/** The middle of fewer than this is the wait for one particular answer. */
export const FEWEST_FOR_A_MEDIAN = 5;

/** "38%", or "<1%" for a share too small to round to one but not nothing. */
export function formatShare(share: number | null): string | null {
  if (share === null) return null;

  const percent = share * 100;
  if (percent > 0 && percent < 1) return "<1%";

  return `${String(Math.round(percent))}%`;
}

/** "Under a day", "1 day", "4.5 days", "23 days". */
export function formatDays(days: number | null): string | null {
  if (days === null) return null;
  if (days < 1) return "Under a day";

  // A decimal means something on a wait of three days and nothing on one of
  // thirty.
  const rounded = days < 10 ? Math.round(days * 10) / 10 : Math.round(days);

  return rounded === 1 ? "1 day" : `${String(rounded)} days`;
}

/** "1 application", "12 applications". */
export function applications(count: number): string {
  return count === 1 ? "1 application" : `${String(count)} applications`;
}

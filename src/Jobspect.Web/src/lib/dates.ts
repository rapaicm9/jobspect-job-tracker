/**
 * Plain calendar dates, which is what the API sends for an applied date or a
 * deadline: `format: date`, no time and no zone.
 *
 * They are deliberately not routed through the account-zone helper the reminder
 * instants use. There is no instant here to place in a zone - the day someone
 * applied is the day they applied, wherever anybody reads it later - and putting
 * one through a conversion is how it becomes the day before.
 */

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * UTC on purpose, and load-bearing.
 *
 * `new Date("2026-08-11")` is parsed as midnight UTC, so formatting it anywhere
 * behind UTC renders the 10th. Pinning the formatter to UTC undoes exactly the
 * shift that parsing introduced.
 */
const formatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: "UTC",
  day: "numeric",
  month: "short",
  year: "numeric",
});

/** "11 Aug 2026", or null for a date the API did not send or we cannot read. */
export function formatDate(value: string | null | undefined): string | null {
  if (typeof value !== "string" || !DATE_ONLY.test(value)) return null;

  const parsed = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return null;

  return formatter.format(parsed);
}

const dayAndMonth = new Intl.DateTimeFormat("en-GB", {
  timeZone: "UTC",
  day: "numeric",
  month: "short",
});

const monthAndYear = new Intl.DateTimeFormat("en-GB", {
  timeZone: "UTC",
  month: "short",
  year: "numeric",
});

/** "11 Aug", for an axis with no room for a year. */
export function formatDayAndMonth(value: string): string | null {
  const at = midnightUtc(value);
  return at === null ? null : dayAndMonth.format(at);
}

/** "Aug 2026". */
export function formatMonth(value: string): string | null {
  const at = midnightUtc(value);
  return at === null ? null : monthAndYear.format(at);
}

function midnightUtc(value: string | null | undefined): number | null {
  if (typeof value !== "string" || !DATE_ONLY.test(value)) return null;

  const parsed = new Date(`${value}T00:00:00Z`).getTime();
  return Number.isNaN(parsed) ? null : parsed;
}

const DAY = 24 * 60 * 60 * 1000;

/**
 * Whole days from one calendar date to another - negative for a date already
 * past, zero for the same day. Null if either side is not a date.
 *
 * Both sides are read at midnight UTC, which is what makes the subtraction exact:
 * two calendar dates have no zone between them, so an hour of daylight saving
 * cannot round the answer down. Which day "today" is *does* depend on a zone, and
 * that question belongs to `todayInZone` in instants.ts - the caller answers it
 * there and hands the result in here.
 */
export function daysUntil(
  date: string | null | undefined,
  today: string | null | undefined,
): number | null {
  const target = midnightUtc(date);
  const from = midnightUtc(today);
  if (target === null || from === null) return null;

  return Math.round((target - from) / DAY);
}

/** A day at the end of one line and its month on the next is a date read twice. */
function unbroken(date: string | null): string | null {
  return date?.replaceAll(" ", "\u00a0") ?? null;
}

/** Half a year, inside which a day and a month can only mean the nearest one. */
const UNMISTAKABLE_DAYS = 182;

/**
 * "11 Aug", or "11 Aug 2025" where leaving the year out could mislead.
 *
 * Which is a date in another year and a long way off. Going by the year alone would
 * put one on every date in the week either side of New Year.
 *
 * It never breaks across two lines.
 */
export function formatShortDate(
  value: string | null | undefined,
  today: string | null | undefined,
): string | null {
  const days = daysUntil(value, today);
  if (days === null) return unbroken(formatDate(value));

  const sameYear = value?.slice(0, 4) === today?.slice(0, 4);

  return unbroken(
    sameYear || Math.abs(days) <= UNMISTAKABLE_DAYS
      ? formatDayAndMonth(value ?? "")
      : formatDate(value),
  );
}

const weekday = new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", weekday: "short" });

/**
 * "Today", "Tomorrow", then "Wed 6 Jan", for a date somebody has to turn up on or
 * answer by.
 */
export function formatComingDay(
  value: string | null | undefined,
  today: string | null | undefined,
): string | null {
  const at = midnightUtc(value);
  const days = daysUntil(value, today);
  if (at === null) return null;
  if (days === 0) return "Today";
  if (days === 1) return "Tomorrow";

  return unbroken(`${weekday.format(at)} ${formatShortDate(value, today) ?? ""}`);
}

const relative = new Intl.RelativeTimeFormat("en-GB", { numeric: "auto" });

/**
 * "today", "yesterday", "41 days ago".
 *
 * Days however many there are, because what this is read for is comparing one
 * application with the next and "a month ago" covers half a column. Null for a day
 * still to come, which has no age.
 */
export function formatDaysAgo(
  date: string | null | undefined,
  today: string | null | undefined,
): string | null {
  const days = daysUntil(date, today);
  if (days === null || days > 0) return null;

  return relative.format(days, "day");
}

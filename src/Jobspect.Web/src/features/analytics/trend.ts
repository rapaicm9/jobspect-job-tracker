/** The latest half year. A longer line has points too close together to read. */
export const TREND_WEEKS = 26;

/** Below this a line suggests a direction that a handful of points cannot show. */
export const FEWEST_WEEKS_FOR_A_LINE = 4;

const WEEK = 7 * 24 * 60 * 60 * 1000;

export interface WeekResponse {
  weekStarting: string;
  count: number;
}

export interface TrendWeek {
  weekStarting: string;
  count: number;
  /** The week that has not finished, whose count is still going to move. */
  inProgress: boolean;
}

export interface Trend {
  /** The latest weeks with no gaps, oldest first. What the line is drawn from. */
  weeks: TrendWeek[];
  /** What the table lists, newest first: every week the line is drawn from, and any after. */
  listed: WeekResponse[];
  /** The weeks something was recorded in before the line starts, newest first. */
  earlier: WeekResponse[];
  /** Recorded weeks after the current one, from an applied date in the future. */
  later: number;
}

function toInstant(date: string): number | null {
  const parsed = Date.parse(`${date}T00:00:00Z`);
  return Number.isNaN(parsed) ? null : parsed;
}

function toDate(instant: number): string {
  return new Date(instant).toISOString().slice(0, 10);
}

/**
 * Weeks nothing was sent in are absent from the response, and between two known
 * weeks an absence is a real zero.
 *
 * Only the drawn window is filled in. An applied date is whatever the user typed,
 * so filling from the first recorded week could mean filling from the year 1.
 *
 * `currentWeek` comes from the API, because which week it is depends on the
 * account's timezone. Without it the line stops at the last week recorded.
 */
export function toTrend(points: WeekResponse[], currentWeek: string | null): Trend {
  const recorded = points
    .filter((point) => toInstant(point.weekStarting) !== null)
    .toSorted((a, b) => a.weekStarting.localeCompare(b.weekStarting));

  const end = currentWeek ?? recorded.at(-1)?.weekStarting ?? null;
  const endsAt = end === null ? null : toInstant(end);
  const drawable = end === null ? [] : recorded.filter((point) => point.weekStarting <= end);
  const first = drawable[0];
  const startsAt = first === undefined ? null : toInstant(first.weekStarting);

  if (end === null || endsAt === null || startsAt === null) {
    return { weeks: [], listed: recorded.toReversed(), earlier: [], later: recorded.length };
  }

  const counts = new Map(drawable.map((point) => [point.weekStarting, point.count]));
  const weeks: TrendWeek[] = [];

  for (let at = Math.max(startsAt, endsAt - (TREND_WEEKS - 1) * WEEK); at <= endsAt; at += WEEK) {
    const weekStarting = toDate(at);
    const count = counts.get(weekStarting);
    weeks.push({
      weekStarting,
      count: count === undefined ? 0 : count,
      inProgress: weekStarting === currentWeek,
    });
  }

  const from = weeks[0]?.weekStarting ?? end;
  const before = drawable.filter(({ weekStarting }) => weekStarting < from);
  const after = recorded.filter(({ weekStarting }) => weekStarting > end);

  return {
    weeks,
    listed: [
      ...after.toReversed(),
      ...weeks.map(({ weekStarting, count }) => ({ weekStarting, count })).toReversed(),
    ],
    earlier: before.toReversed(),
    later: after.length,
  };
}

import { describe, expect, it } from "vitest";

import { toTrend, TREND_WEEKS } from "@/features/analytics/trend";

const week = (weekStarting: string, count = 1) => ({ weekStarting, count });

describe("the weekly trend", () => {
  it("fills a gap between known weeks and runs to the current one", () => {
    const { weeks } = toTrend([week("2026-07-27", 3), week("2026-08-10", 2)], "2026-08-17");

    expect(weeks.map(({ weekStarting, count }) => [weekStarting, count])).toEqual([
      ["2026-07-27", 3],
      ["2026-08-03", 0],
      ["2026-08-10", 2],
      ["2026-08-17", 0],
    ]);
    expect(weeks.map(({ inProgress }) => inProgress)).toEqual([false, false, false, true]);
  });

  it("crosses a clock change without losing or repeating a week", () => {
    const { weeks } = toTrend([week("2026-10-19")], "2026-11-02");

    expect(weeks.map(({ weekStarting }) => weekStarting)).toEqual([
      "2026-10-19",
      "2026-10-26",
      "2026-11-02",
    ]);
  });

  it("stops at the last week recorded when the current one is not known", () => {
    const { weeks } = toTrend([week("2026-08-03"), week("2026-08-10")], null);

    expect(weeks).toHaveLength(2);
    expect(weeks.some(({ inProgress }) => inProgress)).toBe(false);
  });

  it("draws the latest stretch and says what it left out", () => {
    // A mistyped year must not turn into a hundred thousand empty weeks.
    const trend = toTrend([week("0021-08-02"), week("2026-08-10")], "2026-08-17");

    expect(trend.weeks).toHaveLength(TREND_WEEKS);

    // The table has the line's own weeks, the empty ones too, this one first. What came
    // before it is kept apart, and only where there is something to say.
    expect(trend.listed).toHaveLength(TREND_WEEKS);
    expect(trend.listed[0]).toEqual({ weekStarting: "2026-08-17", count: 0 });
    expect(trend.listed[1]).toEqual({ weekStarting: "2026-08-10", count: 1 });
    expect(trend.earlier).toEqual([{ weekStarting: "0021-08-02", count: 1 }]);
  });

  it("does not let a future date push the present off the line", () => {
    const trend = toTrend([week("2026-08-10"), week("2027-08-09")], "2026-08-17");

    expect(trend.weeks.at(-1)?.weekStarting).toBe("2026-08-17");
    expect(trend.later).toBe(1);
  });

  it("is empty when nothing has been recorded, rather than a flat line", () => {
    expect(toTrend([], "2026-08-17").weeks).toEqual([]);
    expect(toTrend([], null).weeks).toEqual([]);
  });
});

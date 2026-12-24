import { afterEach, describe, expect, it, vi } from "vitest";

import { NOT_RECORDED, SHOWN_SLICES, toBreakdown } from "@/features/analytics/breakdown";
import { formatDays, formatShare, shareOf } from "@/features/analytics/format";
import { largestDrop, toFunnel } from "@/features/analytics/funnel";
import { toWeeklyGoal } from "@/features/analytics/goal";
import { describePipeline, describeUnplaced, toOverview } from "@/features/analytics/pipeline";
import { STAGES, UNKNOWN_STAGE } from "@/lib/enums";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("figures that can be absent", () => {
  it("stay absent rather than becoming zero", () => {
    expect(shareOf(0, 0)).toBeNull();
    expect(formatShare(null)).toBeNull();
    expect(formatDays(null)).toBeNull();
  });

  it("keep a real zero", () => {
    expect(formatShare(shareOf(0, 12))).toBe("0%");
  });

  it("do not round something down to nothing", () => {
    expect(formatShare(0.004)).toBe("<1%");
    expect(formatDays(0.2)).toBe("Under a day");
  });

  it("read as a sentence would say them", () => {
    expect(formatShare(0.375)).toBe("38%");
    expect(formatDays(1)).toBe("1 day");
    expect(formatDays(4.46)).toBe("4.5 days");
    expect(formatDays(23.4)).toBe("23 days");
  });
});

describe("the pipeline snapshot", () => {
  it("lists every stage in order, with a zero for each one not sent", () => {
    const { stages } = toOverview({ totalApplied: 3, pipeline: [{ stage: "Offer", count: 3 }] });

    expect(stages.map(({ stage }) => stage)).toEqual([...STAGES]);
    expect(stages.filter(({ count }) => count > 0)).toEqual([{ stage: "Offer", count: 3 }]);
  });

  it("says when the total and the stages disagree", () => {
    const { unplaced } = toOverview({
      totalApplied: 5,
      pipeline: [{ stage: "Applied", count: 4 }],
    });

    expect(unplaced).toBe(1);
    expect(describeUnplaced(unplaced)).toContain("1 application counted in the total has no stage");
    expect(describeUnplaced(0)).toBeNull();
  });

  it("keeps a stage it does not know, without calling it unplaced", () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);

    const overview = toOverview({
      totalApplied: 3,
      pipeline: [
        { stage: "Applied", count: 1 },
        { stage: "Wishlisted", count: 1 },
        { stage: "Parked", count: 1 },
      ],
    });

    expect(overview.stages.at(-1)).toEqual({ stage: UNKNOWN_STAGE, count: 2 });
    expect(overview.unplaced).toBe(0);
  });

  it("describes an empty one in words", () => {
    expect(describePipeline(toOverview({ totalApplied: 0, pipeline: [] }))).toBe(
      "No application has a stage yet.",
    );
  });
});

describe("the funnel", () => {
  const funnel = (total: number, screening: number, interview: number, offer: number) =>
    toFunnel({
      total,
      reachedScreening: screening,
      reachedInterview: interview,
      reachedOffer: offer,
    });

  it("measures every step against everything applied to", () => {
    // Two went straight to Interview. Against the step before this would be 167%.
    const steps = funnel(10, 3, 5, 1);

    expect(steps.map(({ share }) => share)).toEqual([1, 0.3, 0.5, 0.1]);
  });

  it("has no shares when there is nothing to share", () => {
    expect(funnel(0, 0, 0, 0).every(({ share }) => share === null)).toBe(true);
  });

  it("names the step that loses most, ignoring one that gains", () => {
    expect(largestDrop(funnel(10, 3, 5, 1))).toEqual({ from: "Applied", to: "Screening", lost: 7 });
  });

  it("names none when nothing was lost", () => {
    expect(largestDrop(funnel(2, 2, 2, 2))).toBeNull();
    expect(largestDrop(funnel(0, 0, 0, 0))).toBeNull();
  });
});

describe("a breakdown", () => {
  it("keeps the applications that recorded nothing, last", () => {
    const { shown } = toBreakdown([
      { value: null, count: 9 },
      { value: "LinkedIn", count: 3 },
    ]);

    expect(shown.map(({ label }) => label)).toEqual(["LinkedIn", NOT_RECORDED]);
    expect(shown[1]).toMatchObject({ recorded: false, share: 0.75 });
  });

  it("stands when nobody recorded anything", () => {
    expect(toBreakdown([{ value: null, count: 4 }]).shown).toHaveLength(1);
    expect(toBreakdown([]).shown).toEqual([]);
  });

  it("tells a source called Not recorded from one that was not", () => {
    const { shown } = toBreakdown([
      { value: NOT_RECORDED, count: 1 },
      { value: null, count: 1 },
    ]);

    expect(shown.map(({ recorded }) => recorded)).toEqual([true, false]);
  });

  it("draws the largest and counts the rest", () => {
    const many = Array.from({ length: 11 }, (_, index) => ({
      value: `Board ${String(index)}`,
      count: 20 - index,
    }));
    const { shown, hidden, all } = toBreakdown([...many, { value: null, count: 1 }]);

    expect(shown).toHaveLength(SHOWN_SLICES + 1);
    expect(shown.at(-1)?.label).toBe(NOT_RECORDED);
    expect(hidden).toBe(3);
    expect(all).toHaveLength(12);
  });
});

describe("the weekly goal", () => {
  const weekStart = "2026-08-17";

  it("carries no number when no target is set", () => {
    expect(toWeeklyGoal({ target: null, applied: null, weekStart })).toEqual({
      kind: "unset",
      weekStart,
    });
  });

  it("keeps a real zero when one is", () => {
    expect(toWeeklyGoal({ target: 8, applied: 0, weekStart })).toMatchObject({
      kind: "set",
      applied: 0,
    });
  });
});

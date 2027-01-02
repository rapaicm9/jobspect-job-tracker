import { afterEach, describe, expect, it, vi } from "vitest";

import { NOT_RECORDED, SHOWN_SLICES, toBreakdown } from "@/features/analytics/breakdown";
import { formatDays, formatShare, shareOf } from "@/features/analytics/format";
import { toWeeklyGoal } from "@/features/analytics/goal";
import { describeUnplaced, toGroups, toOverview } from "@/features/analytics/pipeline";
import {
  describeStall,
  FEWEST_TO_NAME_A_STALL,
  findStall,
  skippedAStage,
  toProgress,
  type StageProgress,
} from "@/features/analytics/progress";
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

  it("tells what is still going on from what is over", () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);

    const { open, closed, unknown } = toGroups(
      toOverview({
        totalApplied: 11,
        pipeline: [
          { stage: "Applied", count: 3 },
          { stage: "Offer", count: 1 },
          { stage: "Accepted", count: 1 },
          { stage: "Ghosted", count: 4 },
          { stage: "Parked", count: 2 },
        ],
      }),
    );

    expect([open.count, closed.count, unknown]).toEqual([4, 5, 2]);
    expect(open.stages.map(({ count }) => count)).toEqual([3, 0, 0, 1]);
    expect(closed.stages.map(({ stage }) => stage)).toEqual([
      "Accepted",
      "Rejected",
      "Withdrawn",
      "Ghosted",
    ]);
  });
});

describe("what became of them at each stage", () => {
  const sent = (
    stage: string,
    wentFurther: number,
    stillThere: number,
    ended: Record<string, number> = {},
  ) => {
    const counts = Object.entries(ended).map(([outcome, count]) => ({ outcome, count }));
    const reached = wentFurther + stillThere + counts.reduce((sum, { count }) => sum + count, 0);
    return { stage, reached, wentFurther, stillThere, ended: counts };
  };

  const say = (steps: StageProgress[]) => describeStall(steps, findStall(steps));

  it("measures every stage against everything applied to", () => {
    // Two went straight to Interview. Against the stage before this would be 167%.
    const steps = toProgress(
      [
        sent("Applied", 5, 5),
        sent("Screening", 3, 0),
        sent("Interview", 1, 4),
        sent("Offer", 0, 1),
      ],
      10,
    );

    expect(steps.map(({ share }) => share)).toEqual([1, 0.3, 0.5, 0.1]);
  });

  it("has no shares when there is nothing to share", () => {
    expect(toProgress([sent("Applied", 0, 0)], 0)[0]?.share).toBeNull();
  });

  it("keeps every application in exactly one part", () => {
    const [offer] = toProgress(
      [sent("Offer", 0, 2, { Accepted: 3, Rejected: 1, Withdrawn: 4, Ghosted: 1 })],
      40,
    );

    // An offer accepted is as far as anything goes, and not an ending to show
    // among the others.
    expect(offer).toMatchObject({
      wentFurther: 3,
      stillThere: 2,
      stopped: 2,
      left: 4,
      reached: 11,
    });
    expect(offer?.ended.map(({ outcome }) => outcome)).toEqual([
      "Rejected",
      "Withdrawn",
      "Ghosted",
    ]);
  });

  it("keeps an outcome it does not know, without calling it stopped", () => {
    const [applied] = toProgress([sent("Applied", 0, 0, { Archived: 2 })], 2);

    expect(applied).toMatchObject({ stopped: 0, left: 2 });
    expect(applied?.ended).toEqual([{ outcome: UNKNOWN_STAGE, count: 2 }]);
  });

  it("says when more got to a stage than to the one before it", () => {
    const steps = (screening: number, interview: number) =>
      toProgress(
        [
          sent("Applied", 5, 5),
          sent("Screening", 0, screening),
          sent("Interview", 0, interview),
          sent("Offer", 0, 1),
        ],
        10,
      );

    expect(skippedAStage(steps(3, 5))).toBe(true);
    expect(skippedAStage(steps(5, 3))).toBe(false);
    expect(skippedAStage(steps(3, 3))).toBe(false);
  });

  it("names the stage that stops the largest share, not the largest number", () => {
    const steps = toProgress(
      [
        sent("Applied", 25, 11, { Rejected: 14, Ghosted: 7 }),
        sent("Interview", 4, 0, { Rejected: 7, Ghosted: 3 }),
      ],
      57,
    );

    expect(say(steps)).toBe("Interview is where the search stalls: 10 of 14 stopped there.");
  });

  it("leaves out the ones still waiting, and says how many they are", () => {
    const steps = toProgress([sent("Applied", 4, 11, { Rejected: 6 })], 21);

    expect(say(steps)).toBe(
      "Applied is where the search stalls: 6 of 10 stopped there. 11 more are still waiting.",
    );
  });

  it("does not count withdrawing as the search stalling", () => {
    const steps = toProgress([sent("Applied", 1, 0, { Withdrawn: 8, Rejected: 1 })], 10);

    expect(findStall(steps)).toMatchObject({ stopped: 1, settled: 10 });
  });

  it("names the earlier stage on a tie", () => {
    const steps = toProgress(
      [sent("Applied", 5, 0, { Rejected: 5 }), sent("Screening", 5, 0, { Ghosted: 5 })],
      10,
    );

    expect(findStall(steps)?.stage).toBe("Applied");
  });

  it("does not let a handful decide", () => {
    const few = FEWEST_TO_NAME_A_STALL - 1;
    const steps = toProgress([sent("Applied", 0, 3, { Rejected: few })], few + 3);

    expect(say(steps)).toBe("Too few to say where it stalls yet.");
  });

  it("does not call an application that is waiting one that stopped", () => {
    expect(say(toProgress([sent("Applied", 0, 5)], 5))).toBe(
      "Nothing has stopped yet. 5 are waiting for a first reply.",
    );
    expect(say(toProgress([sent("Applied", 0, 1)], 1))).toBe(
      "Nothing has stopped yet. 1 is waiting for a first reply.",
    );
    expect(say(toProgress([sent("Applied", 1, 0), sent("Offer", 0, 1)], 1))).toBe(
      "Nothing has stopped yet.",
    );
  });
});

describe("a breakdown", () => {
  it("keeps the applications that recorded nothing, last", () => {
    const { shown } = toBreakdown([
      { value: null, count: 9, responded: 4 },
      { value: "LinkedIn", count: 3, responded: 0 },
    ]);

    expect(shown.map(({ label }) => label)).toEqual(["LinkedIn", NOT_RECORDED]);
    expect(shown[1]).toMatchObject({ recorded: false, count: 9, replied: 4 });
  });

  it("stands when nobody recorded anything", () => {
    expect(toBreakdown([{ value: null, count: 4, responded: 0 }]).shown).toHaveLength(1);
    expect(toBreakdown([]).shown).toEqual([]);
  });

  it("tells a source called Not recorded from one that was not", () => {
    const { shown } = toBreakdown([
      { value: NOT_RECORDED, count: 1, responded: 0 },
      { value: null, count: 1, responded: 0 },
    ]);

    expect(shown.map(({ recorded }) => recorded)).toEqual([true, false]);
  });

  it("draws the largest and counts the rest", () => {
    const many = Array.from({ length: 11 }, (_, index) => ({
      value: `Board ${String(index)}`,
      count: 20 - index,
      responded: 0,
    }));
    const { shown, hidden, all } = toBreakdown([...many, { value: null, count: 1, responded: 0 }]);

    expect(shown).toHaveLength(SHOWN_SLICES + 1);
    expect(shown.at(-1)?.label).toBe(NOT_RECORDED);
    expect(hidden).toBe(3);
    expect(all).toHaveLength(12);
  });
});

describe("the weekly goal", () => {
  const weekStart = "2026-08-17";

  it("carries no number when no target is set", () => {
    expect(toWeeklyGoal({ target: null, applied: null, weekStart, targetSince: null })).toEqual({
      kind: "unset",
      weekStart,
    });
  });

  it("keeps a real zero when one is", () => {
    expect(
      toWeeklyGoal({ target: 8, applied: 0, weekStart, targetSince: weekStart }),
    ).toMatchObject({
      kind: "set",
      applied: 0,
    });
  });
});

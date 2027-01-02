import {
  ACTIVE_STAGES,
  STAGES,
  TERMINAL_STAGES,
  toStage,
  UNKNOWN_STAGE,
  type Stage,
  type UnknownStage,
} from "@/lib/enums";

import { applications } from "./format";

export interface StageCount {
  stage: Stage | UnknownStage;
  count: number;
}

export interface Overview {
  total: number;
  stages: StageCount[];
  /**
   * Applications counted in the total and in no stage. The read model can hear
   * about an application before it hears which stage it is at.
   */
  unplaced: number;
}

/** The response fields this reads. Structural, so the DTO satisfies it. */
export interface OverviewResponse {
  totalApplied: number;
  pipeline: { stage: string; count: number }[];
}

/**
 * The snapshot names only the stages the account has, so the full list is this
 * client's to hold. A stage missing from it holds no applications, which is one
 * of the two places on this screen where an absence really is a zero.
 */
export function toOverview(response: OverviewResponse): Overview {
  const counts = new Map<Stage | UnknownStage, number>(STAGES.map((stage) => [stage, 0]));
  let placed = 0;

  for (const { stage, count } of response.pipeline) {
    const known = toStage(stage);
    const soFar = counts.get(known);
    counts.set(known, soFar === undefined ? count : soFar + count);
    placed += count;
  }

  const order: (Stage | UnknownStage)[] = [...STAGES, UNKNOWN_STAGE];

  return {
    total: response.totalApplied,
    stages: order.flatMap((stage) => {
      const count = counts.get(stage);
      return count === undefined ? [] : [{ stage, count }];
    }),
    unplaced: Math.max(0, response.totalApplied - placed),
  };
}

export interface StageGroup {
  count: number;
  stages: StageCount[];
}

function groupOf(stages: StageCount[], members: readonly string[]): StageGroup {
  const held = stages.filter(({ stage }) => members.includes(stage));
  return { count: held.reduce((sum, { count }) => sum + count, 0), stages: held };
}

/** What is still going on and what is over, which is the first thing to know. */
export function toGroups({ stages }: Overview): {
  open: StageGroup;
  closed: StageGroup;
  /** At a stage this build does not know, which is neither. */
  unknown: number;
} {
  return {
    open: groupOf(stages, ACTIVE_STAGES),
    closed: groupOf(stages, TERMINAL_STAGES),
    unknown: groupOf(stages, [UNKNOWN_STAGE]).count,
  };
}

/** One group of the chart in a sentence, for anybody who cannot see it. */
export function describeGroup({ stages }: StageGroup): string {
  return `${stages.map(({ stage, count }) => `${stage} ${String(count)}`).join(", ")}.`;
}

export function describeUnplaced(unplaced: number): string | null {
  if (unplaced === 0) return null;

  return `${applications(unplaced)} counted in the total ${unplaced === 1 ? "has" : "have"} no stage recorded yet, so the stages add up to less.`;
}

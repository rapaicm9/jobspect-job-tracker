import { ACTIVE_STAGES, type ActiveStage } from "@/lib/enums";

import { toBreakdown, type Breakdown, type SliceResponse } from "./breakdown";
import { toProgress, type StageProgress, type StageProgressResponse } from "./progress";
import type { WeekResponse } from "./trend";

/** A median and how many applications it rests on. */
export interface Duration {
  days: number | null;
  samples: number;
}

export interface Insights {
  total: number;
  /** The earliest applied date behind the figures. */
  since: string | null;
  progress: StageProgress[];
  /** How many heard back, and what part of everything applied to that is. */
  replied: { count: number; share: number | null };
  toFirstResponse: Duration;
  toOffer: Duration;
  /** Only the stages an application has left. */
  inStage: Partial<Record<ActiveStage, Duration>>;
  /** As sent. The weeks are filled in where the current week is known. */
  trend: WeekResponse[];
  sources: Breakdown;
  workModes: Breakdown;
}

/** The response fields this reads. Structural, so the DTO satisfies it. */
export interface InsightsResponse {
  firstApplied: string | null;
  funnel: { total: number; responded: number };
  stages: StageProgressResponse[];
  rates: { response: number | null };
  timing: {
    medianDaysToFirstResponse: number | null;
    firstResponseSamples: number;
    medianDaysToOffer: number | null;
    offerSamples: number;
    timeInStage: { stage: string; medianDays: number | null; samples: number }[];
  };
  trend: WeekResponse[];
  breakdowns: { source: SliceResponse[]; workMode: SliceResponse[] };
}

export function toInsights({
  firstApplied,
  funnel,
  stages,
  rates,
  timing,
  trend,
  breakdowns,
}: InsightsResponse): Insights {
  return {
    total: funnel.total,
    since: firstApplied,
    progress: toProgress(stages, funnel.total),
    replied: { count: funnel.responded, share: rates.response },
    toFirstResponse: {
      days: timing.medianDaysToFirstResponse,
      samples: timing.firstResponseSamples,
    },
    toOffer: { days: timing.medianDaysToOffer, samples: timing.offerSamples },
    inStage: Object.fromEntries(
      timing.timeInStage
        .filter(({ stage }) => (ACTIVE_STAGES as readonly string[]).includes(stage))
        .map(({ stage, medianDays, samples }) => [stage, { days: medianDays, samples }]),
    ),
    trend: trend.map(({ weekStarting, count }) => ({ weekStarting, count })),
    sources: toBreakdown(breakdowns.source),
    workModes: toBreakdown(breakdowns.workMode),
  };
}

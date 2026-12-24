import { toStage, type Stage, type UnknownStage } from "@/lib/enums";

import { toBreakdown, type Breakdown, type SliceResponse } from "./breakdown";
import { toFunnel, type FunnelResponse, type FunnelStep } from "./funnel";
import type { WeekResponse } from "./trend";

/** A median and how many applications it rests on. */
export interface Duration {
  days: number | null;
  samples: number;
}

export interface Insights {
  total: number;
  funnel: FunnelStep[];
  rates: { response: number | null; interview: number | null; offer: number | null };
  toFirstResponse: Duration;
  toOffer: Duration;
  inStage: ({ stage: Stage | UnknownStage } & Duration)[];
  /** As sent. The weeks are filled in where the current week is known. */
  trend: WeekResponse[];
  sources: Breakdown;
  workModes: Breakdown;
}

/** The response fields this reads. Structural, so the DTO satisfies it. */
export interface InsightsResponse {
  funnel: FunnelResponse;
  rates: Insights["rates"];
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
  funnel,
  rates,
  timing,
  trend,
  breakdowns,
}: InsightsResponse): Insights {
  return {
    total: funnel.total,
    funnel: toFunnel(funnel),
    rates: { response: rates.response, interview: rates.interview, offer: rates.offer },
    toFirstResponse: {
      days: timing.medianDaysToFirstResponse,
      samples: timing.firstResponseSamples,
    },
    toOffer: { days: timing.medianDaysToOffer, samples: timing.offerSamples },
    inStage: timing.timeInStage.map(({ stage, medianDays, samples }) => ({
      stage: toStage(stage),
      days: medianDays,
      samples,
    })),
    trend: trend.map(({ weekStarting, count }) => ({ weekStarting, count })),
    sources: toBreakdown(breakdowns.source),
    workModes: toBreakdown(breakdowns.workMode),
  };
}

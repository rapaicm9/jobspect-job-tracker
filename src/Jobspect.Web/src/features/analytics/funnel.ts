import type { ActiveStage } from "@/lib/enums";

import { shareOf } from "./format";

export interface FunnelResponse {
  total: number;
  reachedScreening: number;
  reachedInterview: number;
  reachedOffer: number;
}

export interface FunnelStep {
  stage: ActiveStage;
  count: number;
  /**
   * Of everything applied to, not of the step before. An application can skip a
   * stage, so more can reach Interview than Screening, and dividing one by the
   * other would report a conversion above 100%.
   */
  share: number | null;
}

export function toFunnel(funnel: FunnelResponse): FunnelStep[] {
  const step = (stage: ActiveStage, count: number): FunnelStep => ({
    stage,
    count,
    share: shareOf(count, funnel.total),
  });

  return [
    step("Applied", funnel.total),
    step("Screening", funnel.reachedScreening),
    step("Interview", funnel.reachedInterview),
    step("Offer", funnel.reachedOffer),
  ];
}

export interface Drop {
  from: ActiveStage;
  to: ActiveStage;
  lost: number;
}

/** The step that loses the most, or null when no step loses anything. */
export function largestDrop(steps: FunnelStep[]): Drop | null {
  let largest: Drop | null = null;

  for (const [index, step] of steps.entries()) {
    const previous = index === 0 ? undefined : steps[index - 1];
    if (previous === undefined) continue;

    const lost = previous.count - step.count;
    if (lost > 0 && (largest === null || lost > largest.lost)) {
      largest = { from: previous.stage, to: step.stage, lost };
    }
  }

  return largest;
}

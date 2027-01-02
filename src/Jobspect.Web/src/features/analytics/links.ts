import { withCampaignScope } from "@/features/campaigns";
import { ACTIVE_STAGES, TERMINAL_STAGES, type ActiveStage, type Stage } from "@/lib/enums";

/**
 * Where a figure leads: to the applications it counted, in the list's own URL
 * vocabulary. Always through the scope, or a figure for one campaign would lead to
 * the applications of all of them.
 */
function listHref(
  stages: readonly Stage[],
  campaignId: string | null,
  lane: ActiveStage | null = null,
): string {
  const query = new URLSearchParams({ stage: stages.join(",") });
  // The stage it is at, or was closed from.
  if (lane !== null) query.set("lane", lane);

  return withCampaignScope(`/applications?${query.toString()}`, campaignId);
}

/** The open ones, at one stage or at any. */
export function openHref(campaignId: string | null, stage: ActiveStage | null = null): string {
  return listHref(ACTIVE_STAGES, campaignId, stage);
}

/** The ones that ended so, wherever they were, or from one stage only. */
export function endedHref(
  campaignId: string | null,
  outcomes: readonly Stage[] = TERMINAL_STAGES,
  from: ActiveStage | null = null,
): string {
  return listHref(outcomes, campaignId, from);
}

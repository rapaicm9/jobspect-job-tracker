import { withCampaignScope } from "@/features/campaigns";
import { ACTIVE_STAGES, TERMINAL_STAGES } from "@/lib/enums";

/**
 * Where the board leads: to a card's own screen, and in two places to the list.
 *
 * Those two are stage filters in the list's own URL vocabulary, which is one
 * comma-joined parameter rather than a repeated one - `parseAsArrayOf` reads
 * `?stage=Applied,Offer`, and `?stage=Applied&stage=Offer` is a different thing
 * it does not read. `links.test.ts` loads these back through the list's own
 * parsers rather than asserting the string, so a change to the separator breaks
 * here instead of silently producing a link that filters nothing.
 *
 * All of them go through `withCampaignScope`, because a link that dropped the scope
 * would send someone reading one job search to a list of all of them.
 */

const SEPARATOR = ",";

/** One application, told where it was opened from so that its way back leads here. */
export function cardHref(applicationId: string, campaignId: string | null): string {
  return withCampaignScope(`/applications/${applicationId}?from=board`, campaignId);
}

/**
 * Everything in one active stage, for a column showing only part of it: the open
 * applications in that lane, since the list draws the closed ones there too.
 */
export function stageListHref(stage: string, campaignId: string | null): string {
  const open = encodeURIComponent(ACTIVE_STAGES.join(SEPARATOR));

  return withCampaignScope(
    `/applications?stage=${open}&lane=${encodeURIComponent(stage)}`,
    campaignId,
  );
}

/**
 * The closed applications, which the board deliberately holds no column for
 * (ADR 0001). This link is the only route to them.
 */
export function closedListHref(campaignId: string | null): string {
  const stages = TERMINAL_STAGES.join(SEPARATOR);

  return withCampaignScope(`/applications?stage=${encodeURIComponent(stages)}`, campaignId);
}

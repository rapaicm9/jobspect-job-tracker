import "server-only";

import { redirect } from "next/navigation";

import { readCampaigns } from "./list-campaigns";

/**
 * Sends a link to a campaign the account no longer has to the same screen over
 * every campaign.
 *
 * Deleting one leaves its id behind in history and in bookmarks, and the API
 * refuses an id it does not know rather than answering with nothing - so without
 * this the screen fails, and trying again fails the same way.
 *
 * Left alone when the campaigns could not be read: that is no evidence the id is
 * wrong.
 */
export async function dropUnknownScope(
  path: string,
  searchParams: Record<string, string | string[] | undefined>,
): Promise<void> {
  const { campaignId, ...rest } = searchParams;
  if (typeof campaignId !== "string") return;

  const read = await readCampaigns();
  if (read.kind === "failed" || read.campaigns.some(({ id }) => id === campaignId)) return;

  const kept = new URLSearchParams();
  for (const [name, value] of Object.entries(rest)) {
    for (const each of [value ?? []].flat()) kept.append(name, each);
  }

  redirect(kept.size === 0 ? path : `${path}?${kept.toString()}`);
}

import "server-only";

import { cache } from "react";

import { api } from "@/server/api/client";
import { verifySession } from "@/server/dal";
import { callAuthenticated } from "@/server/session/call";

import type { Campaign, HeldCampaign } from "../campaign";

export type CampaignsRead = { kind: "loaded"; campaigns: HeldCampaign[] } | { kind: "failed" };

/**
 * Every campaign on the account, with what each holds.
 *
 * Memoised for the render pass: the shell, the scope check and the settings
 * screen all read it. It is not memoised across requests - there is no cache
 * layer here, so the shell pays one small call per authenticated navigation,
 * which is the cost of the control being global.
 */
export const readCampaigns = cache(async (): Promise<CampaignsRead> => {
  const state = await verifySession();
  if (state.status !== "active") return { kind: "failed" };

  const result = await callAuthenticated(state.session, (init) =>
    api.GET("/api/v1/campaigns", init),
  );
  if (!result.ok) return { kind: "failed" };

  return {
    kind: "loaded",
    campaigns: result.data.map(({ id, name, isDefault, applicationCount }) => ({
      id,
      name,
      isDefault,
      applicationCount,
    })),
  };
});

/**
 * The same, for the header.
 *
 * Answers an empty list rather than throwing when the session or the API is not
 * there. A header that cannot list campaigns should render without a switcher,
 * not take down the page around it.
 */
export async function listCampaigns(): Promise<Campaign[]> {
  const read = await readCampaigns();
  if (read.kind === "failed") return [];

  return read.campaigns.map(({ id, name, isDefault }) => ({ id, name, isDefault }));
}

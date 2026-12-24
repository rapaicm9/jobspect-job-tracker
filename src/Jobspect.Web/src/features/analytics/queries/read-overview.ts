import "server-only";

import { api } from "@/server/api/client";
import { requireSession } from "@/server/dal";
import { callAuthenticated } from "@/server/session/call";

import { toOverview, type Overview } from "../pipeline";

export type OverviewRead = { kind: "loaded"; overview: Overview } | { kind: "failed" };

export async function readOverview(campaignId: string | null): Promise<OverviewRead> {
  const session = await requireSession();

  const result = await callAuthenticated(session, (init) =>
    api.GET("/api/v1/analytics/overview", {
      ...init,
      params: { query: campaignId === null ? {} : { campaignId } },
    }),
  );

  if (!result.ok) return { kind: "failed" };

  return { kind: "loaded", overview: toOverview(result.data) };
}

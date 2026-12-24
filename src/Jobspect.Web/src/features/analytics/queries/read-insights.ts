import "server-only";

import { api } from "@/server/api/client";
import { requireSession } from "@/server/dal";
import { callAuthenticated } from "@/server/session/call";

import { toInsights, type Insights } from "../insights";

import { isLocked } from "./is-locked";

export type InsightsRead =
  { kind: "loaded"; insights: Insights } | { kind: "locked" } | { kind: "failed" };

export async function readInsights(campaignId: string | null): Promise<InsightsRead> {
  const session = await requireSession();

  const result = await callAuthenticated(session, (init) =>
    api.GET("/api/v1/analytics/insights", {
      ...init,
      params: { query: campaignId === null ? {} : { campaignId } },
    }),
  );

  if (!result.ok) return { kind: isLocked(result.failure) ? "locked" : "failed" };

  return { kind: "loaded", insights: toInsights(result.data) };
}

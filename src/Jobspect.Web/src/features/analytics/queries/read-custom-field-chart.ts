import "server-only";

import { api } from "@/server/api/client";
import { isLocked } from "@/server/api/is-locked";
import { requireSession } from "@/server/dal";
import { callAuthenticated } from "@/server/session/call";

import { toCustomFieldChart, type CustomFieldChart } from "../custom-field-chart";

export type CustomFieldChartRead =
  | { kind: "loaded"; chart: CustomFieldChart }
  | { kind: "locked" }
  /** No chartable field of that id. A link can outlive the field it named. */
  | { kind: "absent" }
  /** Never an empty chart, which would say the account recorded nothing. */
  | { kind: "unavailable" };

export async function readCustomFieldChart(
  definitionId: string,
  campaignId: string | null,
): Promise<CustomFieldChartRead> {
  const session = await requireSession();

  const result = await callAuthenticated(session, (init) =>
    api.GET("/api/v1/analytics/custom-fields/{definitionId}", {
      ...init,
      params: { path: { definitionId }, query: campaignId === null ? {} : { campaignId } },
    }),
  );

  if (result.ok) return { kind: "loaded", chart: toCustomFieldChart(result.data) };
  if (isLocked(result.failure)) return { kind: "locked" };

  return { kind: result.failure.kind === "not-found" ? "absent" : "unavailable" };
}

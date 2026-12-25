import "server-only";

import { api } from "@/server/api/client";
import { requireSession } from "@/server/dal";
import { callAuthenticated } from "@/server/session/call";

/** `days` is null when the account automates nothing. */
export type FollowUpRuleRead = { kind: "loaded"; days: number | null } | { kind: "failed" };

export async function readFollowUpRule(): Promise<FollowUpRuleRead> {
  const session = await requireSession();

  const result = await callAuthenticated(session, (init) => api.GET("/api/v1/reminder-rule", init));

  if (result.ok) return { kind: "loaded", days: result.data.daysAfterApplied };

  // Having no rule is a 404 on a resource there is at most one of, and it is an
  // answer rather than a failure.
  return result.failure.kind === "not-found" ? { kind: "loaded", days: null } : { kind: "failed" };
}

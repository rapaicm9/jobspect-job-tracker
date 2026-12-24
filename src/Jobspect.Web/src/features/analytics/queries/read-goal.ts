import "server-only";

import { api } from "@/server/api/client";
import { requireSession } from "@/server/dal";
import { callAuthenticated } from "@/server/session/call";

import { toWeeklyGoal, type WeeklyGoal } from "../goal";

export type GoalRead = { kind: "loaded"; goal: WeeklyGoal } | { kind: "failed" };

/** Takes no campaign: the goal is the account's, whichever one is being read. */
export async function readGoal(): Promise<GoalRead> {
  const session = await requireSession();

  const result = await callAuthenticated(session, (init) =>
    api.GET("/api/v1/analytics/goal", init),
  );

  if (!result.ok) return { kind: "failed" };

  return { kind: "loaded", goal: toWeeklyGoal(result.data) };
}

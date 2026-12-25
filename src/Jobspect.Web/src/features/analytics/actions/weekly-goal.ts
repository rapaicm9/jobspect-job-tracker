"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { api } from "@/server/api/client";
import { isLocked } from "@/server/api/is-locked";
import { requireSession } from "@/server/dal";
import { callAuthenticated } from "@/server/session/call";

/** A forgery guard. The range is the API's rule and its message to write. */
const inputSchema = z.object({ target: z.number().int().nullable() });

export type SetWeeklyGoalResult =
  | { kind: "saved" }
  | { kind: "invalid"; fieldErrors: Record<string, string[]> }
  /** The plan does not include setting one, whatever the screen believed. */
  | { kind: "locked" }
  | { kind: "failed" };

/**
 * No idempotency key on either of these: an account has one goal, so setting the
 * same target twice or clearing it twice leaves what doing it once does.
 */
export async function setWeeklyGoal(input: unknown): Promise<SetWeeklyGoalResult> {
  const parsed = inputSchema.safeParse(input);
  if (!parsed.success) return { kind: "failed" };

  const session = await requireSession();

  const result = await callAuthenticated(session, (init) =>
    api.PUT("/api/v1/analytics/goal", { ...init, body: { target: parsed.data.target } }),
  );

  if (result.ok) {
    revalidatePath("/analytics");
    return { kind: "saved" };
  }

  if (isLocked(result.failure)) return { kind: "locked" };

  return result.failure.kind === "validation"
    ? { kind: "invalid", fieldErrors: result.failure.fieldErrors }
    : { kind: "failed" };
}

export async function clearWeeklyGoal(): Promise<{ kind: "cleared" } | { kind: "failed" }> {
  const session = await requireSession();

  const result = await callAuthenticated(session, (init) =>
    api.DELETE("/api/v1/analytics/goal", init),
  );

  if (!result.ok) return { kind: "failed" };

  revalidatePath("/analytics");
  return { kind: "cleared" };
}

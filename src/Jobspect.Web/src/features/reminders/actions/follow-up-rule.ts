"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { api } from "@/server/api/client";
import { toWriteRefusal, type WriteRefusal } from "@/server/api/write-refusal";
import { requireSession } from "@/server/dal";
import { callAuthenticated } from "@/server/session/call";

/** A forgery guard. The range is the API's rule and its message to write. */
const inputSchema = z.object({ days: z.number().int() });

const PATH = "/settings/follow-ups";

/** No key on either: an account has one rule, so repeating a write changes nothing. */
export async function setFollowUpRule(input: unknown): Promise<{ kind: "saved" } | WriteRefusal> {
  const parsed = inputSchema.safeParse(input);
  if (!parsed.success) return { kind: "failed" };

  const session = await requireSession();

  const result = await callAuthenticated(session, (init) =>
    api.PUT("/api/v1/reminder-rule", { ...init, body: { daysAfterApplied: parsed.data.days } }),
  );
  if (!result.ok) return toWriteRefusal(result.failure);

  revalidatePath(PATH);
  return { kind: "saved" };
}

export async function clearFollowUpRule(): Promise<{ kind: "cleared" } | { kind: "failed" }> {
  const session = await requireSession();

  const result = await callAuthenticated(session, (init) =>
    api.DELETE("/api/v1/reminder-rule", init),
  );
  // Already off is what was asked for.
  if (!result.ok && result.failure.kind !== "not-found") return { kind: "failed" };

  revalidatePath(PATH);
  return { kind: "cleared" };
}

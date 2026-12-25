"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { api } from "@/server/api/client";
import { requireSession } from "@/server/dal";
import { callAuthenticated } from "@/server/session/call";

/** A forgery guard. Which names are zones is the API's to say. */
const inputSchema = z.object({ timeZoneId: z.string().max(1000) });

export type UpdateTimeZoneResult =
  | { kind: "saved" }
  | { kind: "invalid"; fieldErrors: Record<string, string[]> }
  | { kind: "failed" };

export async function updateTimeZone(input: unknown): Promise<UpdateTimeZoneResult> {
  const parsed = inputSchema.safeParse(input);
  if (!parsed.success) return { kind: "failed" };

  const session = await requireSession();

  const result = await callAuthenticated(session, (init) =>
    api.PUT("/api/v1/account", { ...init, body: parsed.data }),
  );

  if (result.ok) {
    // Every instant on every screen is read in this zone.
    revalidatePath("/", "layout");
    return { kind: "saved" };
  }

  return result.failure.kind === "validation"
    ? { kind: "invalid", fieldErrors: result.failure.fieldErrors }
    : { kind: "failed" };
}

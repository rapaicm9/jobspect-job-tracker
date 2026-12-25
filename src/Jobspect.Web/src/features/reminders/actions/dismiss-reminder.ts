"use server";

import { z } from "zod";

import { api } from "@/server/api/client";
import { requireSession } from "@/server/dal";
import { callAuthenticated } from "@/server/session/call";

const inputSchema = z.object({ id: z.string().min(1).max(64) });

/**
 * No idempotency key: dismissing twice leaves what dismissing once does. A
 * reminder that is no longer there went with its application, which clears it
 * as surely.
 */
export async function dismissReminder(input: unknown): Promise<{ ok: boolean }> {
  const parsed = inputSchema.safeParse(input);
  if (!parsed.success) return { ok: false };

  const session = await requireSession();

  const result = await callAuthenticated(session, (init) =>
    api.POST("/api/v1/reminders/{id}/dismiss", {
      ...init,
      params: { path: { id: parsed.data.id } },
    }),
  );

  return { ok: result.ok || result.failure.kind === "not-found" };
}

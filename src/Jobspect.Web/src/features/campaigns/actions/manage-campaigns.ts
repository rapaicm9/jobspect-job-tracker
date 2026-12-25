"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { api } from "@/server/api/client";
import { idempotencyHeaders, withInFlightRetry } from "@/server/api/idempotency";
import { toWriteRefusal, type WriteRefusal } from "@/server/api/write-refusal";
import { requireSession } from "@/server/dal";
import { callAuthenticated } from "@/server/session/call";

// Forgery guards. The limits on a name are the API's, and its messages say them.
const name = z.string().max(10_000);
const id = z.string().min(1).max(64);

const createSchema = z.object({ idempotencyKey: z.string().min(1).max(255), name });
const renameSchema = z.object({ id, name });
const deleteSchema = z.object({ id });

export type CampaignWriteResult = { kind: "saved" } | WriteRefusal;

/** Under the shell, because the switcher and the palette both list campaigns. */
function saved(): { kind: "saved" } {
  revalidatePath("/", "layout");
  return { kind: "saved" };
}

export async function createCampaign(input: unknown): Promise<CampaignWriteResult> {
  const parsed = createSchema.safeParse(input);
  if (!parsed.success) return { kind: "failed" };

  const session = await requireSession();

  const result = await withInFlightRetry(parsed.data.idempotencyKey, (key) =>
    callAuthenticated(session, (init) =>
      api.POST("/api/v1/campaigns", {
        ...init,
        body: { name: parsed.data.name },
        headers: { ...init.headers, ...idempotencyHeaders(key) },
      }),
    ),
  );

  return result.ok ? saved() : toWriteRefusal(result.failure);
}

export async function renameCampaign(input: unknown): Promise<CampaignWriteResult> {
  const parsed = renameSchema.safeParse(input);
  if (!parsed.success) return { kind: "failed" };

  const session = await requireSession();

  const result = await callAuthenticated(session, (init) =>
    api.PUT("/api/v1/campaigns/{id}", {
      ...init,
      params: { path: { id: parsed.data.id } },
      body: { name: parsed.data.name },
    }),
  );

  return result.ok ? saved() : toWriteRefusal(result.failure);
}

export async function deleteCampaign(input: unknown): Promise<CampaignWriteResult> {
  const parsed = deleteSchema.safeParse(input);
  if (!parsed.success) return { kind: "failed" };

  const session = await requireSession();

  const result = await callAuthenticated(session, (init) =>
    api.DELETE("/api/v1/campaigns/{id}", { ...init, params: { path: { id: parsed.data.id } } }),
  );

  // Already gone is what was asked for.
  return result.ok || result.failure.kind === "not-found"
    ? saved()
    : toWriteRefusal(result.failure);
}

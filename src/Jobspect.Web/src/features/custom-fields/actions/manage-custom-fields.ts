"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { CUSTOM_FIELD_TYPES } from "@/lib/enums";
import { api } from "@/server/api/client";
import { idempotencyHeaders, withInFlightRetry } from "@/server/api/idempotency";
import { toWriteRefusal, type WriteRefusal } from "@/server/api/write-refusal";
import { requireSession } from "@/server/dal";
import { callAuthenticated } from "@/server/session/call";

// Forgery guards. The real limits are the API's, and its messages say them.
const label = z.string().max(10_000);
const options = z.array(z.string().max(10_000)).max(1_000);

const createSchema = z.object({
  idempotencyKey: z.string().min(1).max(255),
  body: z.object({ label, options, type: z.enum(CUSTOM_FIELD_TYPES) }),
});

const updateSchema = z.object({
  id: z.string().min(1).max(64),
  body: z.object({ label, options, isArchived: z.boolean() }),
});

export type CustomFieldWriteResult = { kind: "saved" } | WriteRefusal;

/** Under the shell: the forms, the list and the charts all read definitions. */
function saved(): { kind: "saved" } {
  revalidatePath("/", "layout");
  return { kind: "saved" };
}

export async function createCustomField(input: unknown): Promise<CustomFieldWriteResult> {
  const parsed = createSchema.safeParse(input);
  if (!parsed.success) return { kind: "failed" };

  const session = await requireSession();

  const result = await withInFlightRetry(parsed.data.idempotencyKey, (key) =>
    callAuthenticated(session, (init) =>
      api.POST("/api/v1/custom-fields", {
        ...init,
        body: parsed.data.body,
        headers: { ...init.headers, ...idempotencyHeaders(key) },
      }),
    ),
  );

  return result.ok ? saved() : toWriteRefusal(result.failure);
}

/**
 * A full replace, archiving included: whether a field is retired is one of its
 * properties, so every edit sends that back too.
 */
export async function updateCustomField(input: unknown): Promise<CustomFieldWriteResult> {
  const parsed = updateSchema.safeParse(input);
  if (!parsed.success) return { kind: "failed" };

  const session = await requireSession();

  const result = await callAuthenticated(session, (init) =>
    api.PUT("/api/v1/custom-fields/{id}", {
      ...init,
      params: { path: { id: parsed.data.id } },
      body: parsed.data.body,
    }),
  );

  return result.ok ? saved() : toWriteRefusal(result.failure);
}

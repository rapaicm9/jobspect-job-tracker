"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { api } from "@/server/api/client";
import { idempotencyHeaders, withInFlightRetry } from "@/server/api/idempotency";
import { requireSession } from "@/server/dal";
import { callAuthenticated } from "@/server/session/call";

const inputSchema = z.object({ idempotencyKey: z.string().min(1).max(255) });

export type PurchaseProResult =
  | { kind: "unlocked" }
  /** The provider said no, which leaves no record and charges nothing. */
  | { kind: "declined" }
  | { kind: "in-flight" }
  | { kind: "failed" };

/**
 * The one-time unlock. The key is what makes a retry one purchase rather than
 * two, on top of the API refusing to charge an account that is already Pro.
 */
export async function purchasePro(input: unknown): Promise<PurchaseProResult> {
  const parsed = inputSchema.safeParse(input);
  if (!parsed.success) return { kind: "failed" };

  const session = await requireSession();

  const result = await withInFlightRetry(parsed.data.idempotencyKey, (key) =>
    callAuthenticated(session, (init) =>
      api.POST("/api/v1/billing/purchase", {
        ...init,
        headers: { ...init.headers, ...idempotencyHeaders(key) },
      }),
    ),
  );

  if (result.ok) {
    // Everything under the shell: a plan changes what most screens offer, and
    // one still showing a locked control after payment reads as a failed one.
    revalidatePath("/", "layout");
    return { kind: "unlocked" };
  }

  if (result.failure.kind === "idempotency-in-flight") return { kind: "in-flight" };

  return result.failure.kind === "server-fault" && result.failure.code === "billing.payment_failed"
    ? { kind: "declined" }
    : { kind: "failed" };
}

"use server";

import { z } from "zod";

import { ACTIVE_STAGES } from "@/lib/enums";

import { requestTransitions, type RowMovesResult } from "../request-transitions";
import { MAX_SELECTED } from "../selection";

const inputSchema = z.object({
  moves: z
    .array(
      z.object({
        applicationId: z.string().min(1).max(64),
        targetStage: z.enum(ACTIVE_STAGES),
      }),
    )
    .min(1)
    .max(MAX_SELECTED),
  idempotencyKey: z.string().min(1).max(255),
});

export type ReopenRowsInput = z.input<typeof inputSchema>;

/** Puts rows that were closed out together back, each in the stage it was in. */
export async function reopenRows(input: unknown): Promise<RowMovesResult> {
  const parsed = inputSchema.safeParse(input);
  if (!parsed.success) return { kind: "failed" };

  return requestTransitions(parsed.data.moves, parsed.data.idempotencyKey);
}

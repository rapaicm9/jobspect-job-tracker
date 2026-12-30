"use server";

import { z } from "zod";

import { ACTIVE_STAGES } from "@/lib/enums";

import { rowAfterMove, type RowMoveResult } from "../row-after-move";

import { advanceApplication } from "./advance-application";

/**
 * Bounded to the active stages, and `closeRow` to the outcomes: see
 * `advance-application.ts` for why they are two exports and not one with a stage.
 */
const inputSchema = z.object({
  applicationId: z.string().min(1).max(64),
  targetStage: z.enum(ACTIVE_STAGES),
  idempotencyKey: z.string().min(1).max(255),
});

export type AdvanceRowInput = z.input<typeof inputSchema>;

/** Moves a row of the list along the pipeline, back along it, or back into it. */
export async function advanceRow(input: unknown): Promise<RowMoveResult> {
  const parsed = inputSchema.safeParse(input);
  if (!parsed.success) return { kind: "failed" };

  return rowAfterMove(parsed.data.applicationId, await advanceApplication(parsed.data));
}

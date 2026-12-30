"use server";

import { z } from "zod";

import { TERMINAL_STAGES } from "@/lib/enums";

import { rowAfterMove, type RowMoveResult } from "../row-after-move";

import { closeApplication } from "./close-application";

const inputSchema = z.object({
  applicationId: z.string().min(1).max(64),
  outcome: z.enum(TERMINAL_STAGES),
  idempotencyKey: z.string().min(1).max(255),
});

export type CloseRowInput = z.input<typeof inputSchema>;

/** Closes a row of the list on an outcome, or corrects the one it closed on. */
export async function closeRow(input: unknown): Promise<RowMoveResult> {
  const parsed = inputSchema.safeParse(input);
  if (!parsed.success) return { kind: "failed" };

  return rowAfterMove(parsed.data.applicationId, await closeApplication(parsed.data));
}

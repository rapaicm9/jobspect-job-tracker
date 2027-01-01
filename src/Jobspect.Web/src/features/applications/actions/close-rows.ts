"use server";

import { z } from "zod";

import { requestTransitions, type RowMovesResult } from "../request-transitions";
import { CLOSE_SEVERAL_AS, MAX_SELECTED } from "../selection";

const inputSchema = z.object({
  applicationIds: z.array(z.string().min(1).max(64)).min(1).max(MAX_SELECTED),
  outcome: z.enum(CLOSE_SEVERAL_AS),
  idempotencyKey: z.string().min(1).max(255),
});

export type CloseRowsInput = z.input<typeof inputSchema>;

/** Closes several rows of the list on one outcome. */
export async function closeRows(input: unknown): Promise<RowMovesResult> {
  const parsed = inputSchema.safeParse(input);
  if (!parsed.success) return { kind: "failed" };

  const { applicationIds, outcome, idempotencyKey } = parsed.data;

  return requestTransitions(
    applicationIds.map((applicationId) => ({ applicationId, targetStage: outcome })),
    idempotencyKey,
  );
}

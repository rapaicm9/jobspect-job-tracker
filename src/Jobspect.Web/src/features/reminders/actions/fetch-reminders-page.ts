"use server";

import { z } from "zod";

import { listReminders, type RemindersRead } from "../queries/list-reminders";

/** Opaque to this client, so a sane length is all there is to check. */
const inputSchema = z.object({ cursor: z.string().min(1).max(512).nullable() });

export async function fetchRemindersPage(input: unknown): Promise<RemindersRead> {
  const parsed = inputSchema.safeParse(input);

  return parsed.success ? listReminders(parsed.data.cursor) : { kind: "failed" };
}

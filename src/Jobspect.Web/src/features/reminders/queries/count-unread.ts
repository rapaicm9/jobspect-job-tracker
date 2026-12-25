import "server-only";

import { api } from "@/server/api/client";
import type { Session } from "@/server/dal";
import { callAuthenticated } from "@/server/session/call";

/** Null when it could not be read. */
export async function countUnreadReminders(session: Session): Promise<number | null> {
  const result = await callAuthenticated(session, (init) =>
    api.GET("/api/v1/reminders/unread-count", init),
  );

  return result.ok ? result.data.count : null;
}

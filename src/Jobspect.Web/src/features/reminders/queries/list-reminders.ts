import "server-only";

import { api } from "@/server/api/client";
import { requireSession, type Session } from "@/server/dal";
import { callAuthenticated } from "@/server/session/call";

import { toReminder, type ReminderPage, type ReminderSubject } from "../reminder";

const PAGE_SIZE = 25;

export type RemindersRead = { kind: "page"; page: ReminderPage } | { kind: "failed" };

export async function listReminders(cursor: string | null): Promise<RemindersRead> {
  const session = await requireSession();

  const result = await callAuthenticated(session, (init) =>
    api.GET("/api/v1/reminders", {
      ...init,
      params: { query: { limit: PAGE_SIZE, ...(cursor === null ? {} : { cursor }) } },
    }),
  );
  if (!result.ok) return { kind: "failed" };

  const { items, nextCursor } = result.data;
  const subjects = await readSubjects(session, [
    ...new Set(items.map(({ applicationId }) => applicationId)),
  ]);

  return {
    kind: "page",
    page: { reminders: items.map((item) => toReminder(item, subjects)), nextCursor },
  };
}

/**
 * What the applications on one page are called, in one call.
 *
 * A reminder carries an id and nothing more, because the module that raises it
 * may not read the one holding the names. Failing costs the names and not the
 * feed: a reminder that cannot say which job it means still links to it.
 */
async function readSubjects(
  session: Session,
  ids: string[],
): Promise<ReadonlyMap<string, ReminderSubject>> {
  if (ids.length === 0) return new Map();

  const result = await callAuthenticated(session, (init) =>
    api.GET("/api/v1/applications", { ...init, params: { query: { ids, limit: ids.length } } }),
  );
  if (!result.ok) return new Map();

  return new Map(result.data.items.map(({ id, role, companyName }) => [id, { role, companyName }]));
}

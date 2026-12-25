import type { Metadata } from "next";

import { RemindersFeed } from "@/features/reminders";
import { listReminders } from "@/features/reminders/server";
import { todayInZone } from "@/lib/instants";
import { getAccount, requireSession } from "@/server/dal";
import { Panel, PanelUnavailable } from "@/ui/panel";

export const metadata: Metadata = { title: "Reminders — Jobspect" };

export default async function RemindersPage() {
  await requireSession();

  const [read, account] = await Promise.all([listReminders(null), getAccount()]);
  const timeZoneId = account?.timeZoneId ?? null;

  return (
    <div className="flex flex-col gap-6">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">Reminders</h1>
        <p className="text-sm text-muted-foreground">
          Interviews, deadlines and follow-ups Jobspect has raised, most recent first.
        </p>
      </div>

      {read.kind === "failed" ? (
        <Panel title="Reminders">
          <PanelUnavailable subject="Your reminders" />
        </Panel>
      ) : read.page.reminders.length === 0 ? (
        // Only what has been said. Nothing here hints at what is still to come.
        <div className="rounded-lg border border-dashed border-border px-6 py-12 text-center">
          <p className="font-medium text-foreground">No reminders yet</p>
          <p className="mx-auto mt-1 max-w-prose text-sm text-muted-foreground">
            Add an interview or a deadline to an application and Jobspect will remind you here.
          </p>
        </div>
      ) : (
        <RemindersFeed
          initialPage={read.page}
          timeZoneId={timeZoneId}
          today={todayInZone(timeZoneId)}
        />
      )}
    </div>
  );
}

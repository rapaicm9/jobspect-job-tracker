"use client";

// Client-owned for the reasons §5 names: the later pages of a cursor list, and a
// dismissal that shows before the server has answered.

import {
  QueryClient,
  QueryClientProvider,
  useInfiniteQuery,
  useQueryClient,
  type InfiniteData,
} from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";

import { formatDate } from "@/lib/dates";
import { toZonedInput } from "@/lib/instants";
import { cn } from "@/lib/utils";
import { Button } from "@/ui/button";
import { FormError } from "@/ui/fields/form-actions";
import { PanelNote } from "@/ui/panel";

import { dismissReminder } from "../actions/dismiss-reminder";
import { fetchRemindersPage } from "../actions/fetch-reminders-page";
import { describeReminder, groupByDay, type Reminder, type ReminderPage } from "../reminder";
import { unreadChanged } from "../unread-signal";

const QUERY_KEY = ["reminders"] as const;

export interface RemindersFeedProps {
  initialPage: ReminderPage;
  timeZoneId: string | null;
  /** The account's own today, so the first day can be called that. */
  today: string;
}

export function RemindersFeed(props: RemindersFeedProps) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: { queries: { staleTime: 30_000, refetchOnWindowFocus: false } },
      }),
  );

  return (
    <QueryClientProvider client={queryClient}>
      <Feed {...props} />
    </QueryClientProvider>
  );
}

function Feed({ initialPage, timeZoneId, today }: RemindersFeedProps) {
  const queryClient = useQueryClient();
  const [problem, setProblem] = useState<string | null>(null);

  const { data, error, fetchNextPage, hasNextPage, isFetchingNextPage } = useInfiniteQuery({
    queryKey: QUERY_KEY,
    queryFn: async ({ pageParam }) => {
      const result = await fetchRemindersPage({ cursor: pageParam });
      if (result.kind === "failed") throw new Error("The next page could not be read.");

      return result.page;
    },
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage: ReminderPage) => lastPage.nextCursor ?? undefined,
    initialData: { pages: [initialPage], pageParams: [null] },
    retry: false,
  });

  const mark = (id: string, dismissed: boolean) => {
    queryClient.setQueryData<InfiniteData<ReminderPage, string | null>>(QUERY_KEY, (current) =>
      current === undefined
        ? current
        : {
            ...current,
            pages: current.pages.map((page) => ({
              ...page,
              reminders: page.reminders.map((reminder) =>
                reminder.id === id ? { ...reminder, dismissed } : reminder,
              ),
            })),
          },
    );
  };

  const dismiss = async (reminder: Reminder) => {
    setProblem(null);
    mark(reminder.id, true);

    // A rejection is a request that never came back, which is a refusal too.
    const { ok } = await dismissReminder({ id: reminder.id }).catch(() => ({ ok: false }));
    if (ok) {
      unreadChanged();
      return;
    }

    mark(reminder.id, false);
    setProblem("That reminder was not dismissed. Try again in a moment.");
  };

  const days = groupByDay(
    data.pages.flatMap((page) => page.reminders),
    timeZoneId,
  );

  return (
    <div className="flex flex-col gap-6">
      <FormError message={problem} />

      {days.map(({ day, reminders }) => (
        <section key={day} aria-labelledby={`day-${day}`} className="flex flex-col gap-2">
          <h2 id={`day-${day}`} className="text-sm font-medium text-muted-foreground">
            {day === today ? "Today" : formatDate(day)}
          </h2>
          <ul className="divide-y divide-border rounded-lg border border-border bg-card">
            {reminders.map((reminder) => (
              <ReminderRow
                key={reminder.id}
                reminder={reminder}
                timeZoneId={timeZoneId}
                onDismiss={() => void dismiss(reminder)}
              />
            ))}
          </ul>
        </section>
      ))}

      {error !== null && (
        <PanelNote>Earlier reminders could not be read. Try again in a moment.</PanelNote>
      )}

      {hasNextPage && (
        <Button
          type="button"
          variant="outline"
          className="self-center"
          disabled={isFetchingNextPage}
          onClick={() => void fetchNextPage()}
        >
          {isFetchingNextPage ? "Loading…" : "Load earlier reminders"}
        </Button>
      )}
    </div>
  );
}

interface ReminderRowProps {
  reminder: Reminder;
  timeZoneId: string | null;
  onDismiss: () => void;
}

function ReminderRow({ reminder, timeZoneId, onDismiss }: ReminderRowProps) {
  // One dismissed here keeps its button, inert. Taking it away would drop a
  // keyboard user's place back to the top of the page.
  const [arrivedDismissed] = useState(reminder.dismissed);

  const { subject, dismissed } = reminder;
  const name =
    subject === null
      ? "View application"
      : subject.companyName === null
        ? subject.role
        : `${subject.role} at ${subject.companyName}`;

  return (
    <li className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 p-4">
      <div className="min-w-0 space-y-1">
        <p
          className={cn(
            "text-sm font-medium break-words",
            dismissed ? "text-muted-foreground" : "text-foreground",
          )}
        >
          {describeReminder(reminder, timeZoneId)}
        </p>
        <p className="text-sm break-words text-muted-foreground">
          <time dateTime={reminder.dueAt} className="tabular-nums">
            {toZonedInput(reminder.dueAt, timeZoneId)?.slice(11)}
          </time>
          {" · "}
          <Link
            href={`/applications/${reminder.applicationId}`}
            className="rounded-sm underline underline-offset-4 outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-focus-ring"
          >
            {name}
          </Link>
        </p>
      </div>

      {arrivedDismissed ? (
        <span className="text-sm text-muted-foreground">Dismissed</span>
      ) : (
        <Button
          type="button"
          variant={dismissed ? "ghost" : "outline"}
          size="sm"
          aria-disabled={dismissed}
          onClick={() => {
            if (!dismissed) onDismiss();
          }}
        >
          {dismissed ? "Dismissed" : "Dismiss"}
          <span className="sr-only">
            {" "}
            {describeReminder(reminder, timeZoneId)}, {name}
          </span>
        </Button>
      )}
    </li>
  );
}

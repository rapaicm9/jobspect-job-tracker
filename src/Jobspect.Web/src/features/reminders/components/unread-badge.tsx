"use client";

// The third of §5's three uses of TanStack Query. Its provider is here rather
// than in the shell, so that it is no closer to hand for a fourth.

import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";

import { onUnreadChanged } from "../unread-signal";

/** Reminders are swept once a minute, so asking more often learns nothing. */
const POLL_MS = 60_000;

/** Past this the exact number is not what anybody is reading. */
const MOST_SHOWN = 99;

async function fetchUnreadCount(): Promise<number> {
  // Not followed: an ended session answers with the login page.
  const response = await fetch("/reminders/unread-count", { redirect: "error" });
  if (!response.ok) throw new Error("The unread count could not be read.");

  return ((await response.json()) as { count: number }).count;
}

export function UnreadBadge() {
  const [queryClient] = useState(() => new QueryClient());

  return (
    <QueryClientProvider client={queryClient}>
      <Count />
    </QueryClientProvider>
  );
}

function Count() {
  // A failed poll keeps the last count, and the next one is a minute away.
  const { data: count = 0, refetch } = useQuery({
    queryKey: ["unread-count"],
    queryFn: fetchUnreadCount,
    refetchInterval: POLL_MS,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: "always",
    retry: false,
  });

  useEffect(() => onUnreadChanged(() => void refetch()), [refetch]);

  if (count === 0) return null;

  return (
    <>
      <span
        aria-hidden="true"
        className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-xs font-medium text-primary-foreground tabular-nums"
      >
        {count > MOST_SHOWN ? `${String(MOST_SHOWN)}+` : count}
      </span>
      <span className="sr-only">{count} unread</span>
    </>
  );
}

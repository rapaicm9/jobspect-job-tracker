"use client";

// An error boundary has to be a Client Component. Each panel reports its own
// failed read, so what reaches this is the session itself being unreadable.

import { Button } from "@/ui/button";

export default function AnalyticsError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="rounded-lg border border-border px-6 py-12 text-center">
      <p className="font-medium text-foreground">We could not load your analytics</p>
      <p className="mx-auto mt-1 max-w-prose text-sm text-muted-foreground">
        Nothing you recorded has changed. Trying again usually works.
      </p>

      <Button type="button" onClick={reset} className="mt-6">
        Try again
      </Button>
    </div>
  );
}

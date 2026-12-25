"use client";

// Below the settings frame, so the other sections stay reachable.

import { Button } from "@/ui/button";

export default function SettingsError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="rounded-lg border border-border px-6 py-12 text-center">
      <p className="font-medium text-foreground">We could not load these settings</p>
      <p className="mx-auto mt-1 max-w-prose text-sm text-muted-foreground">
        Nothing has changed. Trying again usually works.
      </p>

      <Button type="button" onClick={reset} className="mt-6">
        Try again
      </Button>
    </div>
  );
}

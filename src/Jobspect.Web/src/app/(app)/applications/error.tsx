"use client";

// Scoped to this route rather than the shell, so the nav, the account and sign-out
// stay usable while the list is the only thing that failed.

import { RouteError, type RouteErrorBoundaryProps } from "@/ui/route-error";

export default function ApplicationsError(props: RouteErrorBoundaryProps) {
  return (
    <div data-wide className="flex flex-col gap-6 max-sm:gap-5">
      <h1 className="text-2xl font-semibold tracking-tight text-foreground">Applications</h1>
      <RouteError
        {...props}
        title="We could not load your applications"
        description="Nothing you recorded has changed. Trying again usually works."
      />
    </div>
  );
}

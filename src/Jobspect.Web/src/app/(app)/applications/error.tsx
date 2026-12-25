"use client";

// Scoped to this route rather than the shell, so the nav, the account and sign-out
// stay usable while the list is the only thing that failed.

import { RouteError, type RouteErrorBoundaryProps } from "@/ui/route-error";

export default function ApplicationsError(props: RouteErrorBoundaryProps) {
  return (
    <RouteError
      {...props}
      title="We could not load your applications"
      description="Nothing has changed - this is a problem reading them, not a problem with them. Trying again usually works."
    />
  );
}

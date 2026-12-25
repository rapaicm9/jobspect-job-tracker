"use client";

// For any screen here without words of its own. Inside the shell, so there is
// still somewhere else to go.

import { RouteError, type RouteErrorBoundaryProps } from "@/ui/route-error";

export default function AppError(props: RouteErrorBoundaryProps) {
  return (
    <RouteError
      {...props}
      title="We could not load this page"
      description="Nothing you recorded has changed. Trying again usually works."
    />
  );
}

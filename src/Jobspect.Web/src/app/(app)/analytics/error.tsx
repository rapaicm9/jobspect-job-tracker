"use client";

import { RouteError, type RouteErrorBoundaryProps } from "@/ui/route-error";

export default function AnalyticsError(props: RouteErrorBoundaryProps) {
  return (
    <RouteError
      {...props}
      title="We could not load your analytics"
      description="Nothing you recorded has changed. Trying again usually works."
    />
  );
}

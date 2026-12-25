"use client";

import { RouteError, type RouteErrorBoundaryProps } from "@/ui/route-error";

export default function ApplicationDetailError(props: RouteErrorBoundaryProps) {
  return (
    <RouteError
      {...props}
      title="We could not load this application"
      description="Nothing has changed - this is a problem reading it, not a problem with it. Trying again usually works."
    />
  );
}

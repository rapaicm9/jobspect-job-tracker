"use client";

// Below the settings frame, so the other sections stay reachable.

import { RouteError, type RouteErrorBoundaryProps } from "@/ui/route-error";

export default function SettingsError(props: RouteErrorBoundaryProps) {
  return (
    <RouteError
      {...props}
      title="We could not load these settings"
      description="Nothing has changed. Trying again usually works."
    />
  );
}

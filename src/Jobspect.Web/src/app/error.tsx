"use client";

// What is left when the shell itself could not be drawn, and for the pages that
// have none.

import { RouteError, type RouteErrorBoundaryProps } from "@/ui/route-error";

export default function RootError(props: RouteErrorBoundaryProps) {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center px-6 py-16">
      <RouteError
        {...props}
        title="Something went wrong"
        description="Nothing you recorded has changed. Trying again usually works."
      />
    </main>
  );
}

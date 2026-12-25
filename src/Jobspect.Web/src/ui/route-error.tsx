"use client";

import { Button } from "@/ui/button";

/** What Next hands an `error.tsx`. */
export interface RouteErrorBoundaryProps {
  error: Error & { digest?: string };
  /** Asks the server again. Its sibling `reset` only draws the same failure. */
  retry: () => void;
}

export interface RouteErrorProps extends RouteErrorBoundaryProps {
  title: string;
  description: string;
}

/**
 * A screen that could not be read, with the way back on it.
 *
 * The digest is all that is shown of what happened. It is what the server logged
 * beside the real reason, so quoting it is enough to find that.
 */
export function RouteError({ error, retry, title, description }: RouteErrorProps) {
  return (
    <div role="alert" className="rounded-lg border border-border px-6 py-12 text-center">
      <p className="font-medium text-foreground">{title}</p>
      <p className="mx-auto mt-1 max-w-prose text-sm text-muted-foreground">{description}</p>

      <Button type="button" onClick={retry} className="mt-6">
        Try again
      </Button>

      {error.digest !== undefined && (
        <p className="mt-4 text-xs text-muted-foreground">Reference {error.digest}</p>
      )}
    </div>
  );
}

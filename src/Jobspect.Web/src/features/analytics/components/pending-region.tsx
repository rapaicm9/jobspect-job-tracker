"use client";

// Client-owned because only the browser knows what has been asked for and is not
// here yet: the address changes at once, and what the server drew has not.

import { parseAsString, useQueryState } from "nuqs";
import { useState } from "react";

import { cn } from "@/lib/utils";

export interface PendingRegionProps {
  /** The choice in the address that decides what is in here. */
  param: "campaignId" | "field";
  /** What the server drew it for. */
  drawnFor: string | null;
  /** What an address without the choice means. */
  byDefault: string | null;
  /** What each choice is called. */
  names: Record<string, string>;
  /** What it is called when nothing is chosen. */
  none: string;
  /** Names the region, where it is big enough to be one. */
  label?: string;
  className?: string;
  children: React.ReactNode;
}

/**
 * Figures that belong to a choice, and whether they belong to the one just made.
 *
 * Until the new ones arrive the old ones stay, under a control that already says
 * something else. So they step back, and it is said aloud when they are replaced.
 */
export function PendingRegion({
  param,
  drawnFor,
  byDefault,
  names,
  none,
  label,
  className,
  children,
}: PendingRegionProps) {
  const [chosen] = useQueryState(param, parseAsString);
  const wanted = chosen ?? byDefault;
  const isPending = wanted !== drawnFor;

  const [last, setLast] = useState(drawnFor);
  const [hasChanged, setHasChanged] = useState(false);
  if (last !== drawnFor) {
    setLast(drawnFor);
    setHasChanged(true);
  }

  const nameOf = (id: string | null) => (id === null ? none : (names[id] ?? "what you chose"));

  return (
    <div role={label === undefined ? undefined : "region"} aria-label={label} aria-busy={isPending}>
      <p role="status" className="sr-only">
        {isPending
          ? `Loading ${nameOf(wanted)}…`
          : hasChanged
            ? `Showing ${nameOf(drawnFor)}.`
            : ""}
      </p>
      <div className={cn(className, isPending && "opacity-60")}>{children}</div>
    </div>
  );
}

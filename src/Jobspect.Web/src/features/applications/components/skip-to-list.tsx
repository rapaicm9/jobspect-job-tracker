"use client";

// Client-owned because it moves focus to whichever row is the list's stop.

import { rowLink } from "../row-keyboard";

/**
 * Past what is next, the tools and the headings, which are a dozen stops. First on the
 * page, and out of sight until a keyboard reaches it.
 */
export function SkipToList() {
  return (
    <a
      href="#applications-list"
      className="sr-only rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground focus:not-sr-only focus:absolute focus:top-3 focus:left-3 focus:z-50"
      onClick={(event) => {
        const row = rowLink();
        if (row === null) return;

        event.preventDefault();
        row.focus();
      }}
    >
      Skip to the list
    </a>
  );
}

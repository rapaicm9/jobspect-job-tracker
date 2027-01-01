"use client";

// Client-owned because it writes the URL.

import { useQueryStates, type Options } from "nuqs";
import { useState, useTransition } from "react";

import { asShown, DEFAULT_FILTERS, filterParsers, type ApplicationFilters } from "../filters";

/** Null puts one back to what it is when nothing is asked. */
export type FilterChanges = {
  [Key in keyof ApplicationFilters]?: ApplicationFilters[Key] | null;
};

export type SetFilters = (changes: FilterChanges, options?: Options) => Promise<unknown>;

export interface ListFilters {
  filters: ApplicationFilters;
  setFilters: SetFilters;
  /** While the server is rendering the first page of what was just asked for. */
  isPending: boolean;
}

function withChanges(filters: ApplicationFilters, changes: FilterChanges): ApplicationFilters {
  const stated = Object.entries(changes).map(([name, value]) => [
    name,
    value ?? DEFAULT_FILTERS[name as keyof ApplicationFilters],
  ]);

  return { ...filters, ...(Object.fromEntries(stated) as Partial<ApplicationFilters>) };
}

/** Called once, by what holds every control, so that they cannot tell different stories. */
export function useListFilters(): ListFilters {
  const [isPending, startTransition] = useTransition();

  const [addressed, setAddressed] = useQueryStates(filterParsers, {
    // The whole mechanism. nuqs defaults to a client-only URL update, which would
    // change the address bar and leave the server holding the first page it fetched
    // for the old filters. This asks for the RSC tree to re-render.
    shallow: false,
    // Each is a step the browser's Back can take again.
    history: "push",
    // Pairs with the above, so that the list can say it is about to be replaced.
    startTransition,
  });

  /**
   * What has been asked for and not yet written to the address.
   *
   * nuqs answers a change from what it last worked out, and a render that React started
   * for an earlier change and gave up on can have left that empty. So a change made while
   * another is loading showed no filters at all for a few frames, and whatever had focus
   * among them lost it. Once the address is written the two agree again.
   */
  const [ahead, setAhead] = useState<ApplicationFilters | null>(null);
  const filters = ahead ?? addressed;

  const setFilters: SetFilters = async (changes, options) => {
    const next = withChanges(filters, changes);
    setAhead(next);

    try {
      await setAddressed(changes, options);
    } finally {
      // Unless something has been asked for since, which has a write of its own.
      setAhead((current) => (current === next ? null : current));
    }
  };

  return { filters: asShown(filters), setFilters, isPending };
}

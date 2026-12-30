"use client";

// Client-owned because it writes the URL.

import { useQueryStates } from "nuqs";
import { useTransition } from "react";

import { asShown, filterParsers, type ApplicationFilters } from "../filters";

export type SetFilters = ReturnType<typeof useQueryStates<typeof filterParsers>>[1];

export interface ListFilters {
  filters: ApplicationFilters;
  setFilters: SetFilters;
  /** While the server is rendering the first page of what was just asked for. */
  isPending: boolean;
}

export function useListFilters(): ListFilters {
  const [isPending, startTransition] = useTransition();

  const [filters, setFilters] = useQueryStates(filterParsers, {
    // The whole mechanism. nuqs defaults to a client-only URL update, which would
    // change the address bar and leave the server holding the first page it fetched
    // for the old filters. This asks for the RSC tree to re-render.
    shallow: false,
    // Pairs with the above, so that the list can say it is about to be replaced.
    startTransition,
  });

  return { filters: asShown(filters), setFilters, isPending };
}

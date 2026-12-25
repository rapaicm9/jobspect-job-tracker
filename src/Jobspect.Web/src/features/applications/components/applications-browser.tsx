"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";

import { FormError } from "@/ui/fields/form-actions";

import type { CustomFieldDefinition } from "../custom-field-answers";
import type { ApplicationFilters } from "../filters";
import type { ApplicationRow } from "../to-application-row";
import type { ViewPreferences } from "../view-preferences";

import { ApplicationsList } from "./applications-list";
import { CustomFieldFilter } from "./custom-field-filter";
import { FilterBar } from "./filter-bar";

export interface ApplicationsBrowserProps {
  filters: ApplicationFilters;
  preferences: ViewPreferences;
  stages: readonly string[];
  /** Null when they could not be read. */
  definitions: readonly CustomFieldDefinition[] | null;
  canUseCustomFields: boolean;
  initialPage: { rows: ApplicationRow[]; nextCursor: string | null; refused: string | null };
}

/**
 * The Query provider, scoped to the one screen that needs it.
 *
 * §5 permits TanStack Query in three places and this is the first; a provider in
 * the shell would make a fourth use the path of least resistance. nuqs's adapter
 * used to sit here too and now lives in the shell layout, because the campaign
 * switcher writes URL state from the header and a provider cannot be below its
 * consumer.
 */
export function ApplicationsBrowser({
  filters,
  preferences,
  stages,
  definitions,
  canUseCustomFields,
  initialPage,
}: ApplicationsBrowserProps) {
  // Created once per mount rather than at module scope, which on the server
  // would be one cache shared by every request and therefore by every account.
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            // The server rendered this page a moment ago. Refetching it on mount
            // would ask the API for what is already on the screen.
            staleTime: 30_000,
            refetchOnWindowFocus: false,
          },
        },
      }),
  );

  return (
    <QueryClientProvider client={queryClient}>
      <div className="flex flex-col gap-3">
        <FilterBar stages={stages} definitions={canUseCustomFields ? (definitions ?? []) : []} />
        <CustomFieldFilter definitions={definitions} entitled={canUseCustomFields} />
      </div>
      <FormError message={initialPage.refused} />
      <ApplicationsList filters={filters} preferences={preferences} initialPage={initialPage} />
    </QueryClientProvider>
  );
}

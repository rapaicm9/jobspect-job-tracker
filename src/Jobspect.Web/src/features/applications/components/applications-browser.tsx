"use client";

// Client-owned because the list under it accumulates pages, and the provider that holds
// them is above it.

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";

import { UpgradePrompt } from "@/features/billing";
import { FormError } from "@/ui/fields/form-actions";

import type { CustomFieldDefinition } from "../custom-field-answers";
import { toSearch, withoutCustomFields, type ApplicationFilters } from "../filters";
import type { Reading } from "../next-date";
import type { FirstPage } from "../queries/list-applications";
import { nothingSelected, type Selection } from "../selection";
import type { ViewPreferences } from "../view-preferences";

import { ApplicationsList } from "./applications-list";
import { ListTools } from "./list-tools";
import { useListFilters } from "./use-list-filters";

const NONE_READ: readonly CustomFieldDefinition[] = [];

export interface ApplicationsBrowserProps {
  filters: ApplicationFilters;
  preferences: ViewPreferences;
  /** Null when they could not be read. */
  definitions: readonly CustomFieldDefinition[] | null;
  canUseCustomFields: boolean;
  /** What the link asked for and this account may not have, when it asked for any. */
  withheld: "filter" | "order" | null;
  campaigns: { id: string; name: string }[];
  reading: Reading;
  accountId: string | null;
  initialPage: FirstPage;
}

/**
 * The controls and the list they control, over one Query provider.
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
  definitions,
  canUseCustomFields,
  withheld,
  campaigns,
  reading,
  accountId,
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
            // Asked for even when the browser believes there is no connection. It would
            // otherwise wait for one, and a button that waits looks like one that does
            // nothing.
            networkMode: "always",
          },
        },
      }),
  );

  // One reading of the URL for the controls and for the headings of the list, which are
  // controls too.
  const { filters: asked, ...rest } = useListFilters();
  // Without the paid half when the account may not use it, as the page asked for them.
  const controls = { ...rest, filters: canUseCustomFields ? asked : withoutCustomFields(asked) };

  /** Null unless rows are being picked. The tools begin it and the list does the rest. */
  const [selection, setSelection] = useState<Selection | null>(null);
  const listed = toSearch(filters);
  // Another list, and some of what was picked may not be in it. Nobody should close out
  // an application they cannot see.
  if (selection !== null && selection.of !== listed) setSelection(nothingSelected(listed));

  return (
    <QueryClientProvider client={queryClient}>
      <div className="flex flex-col gap-2">
        <h2 className="sr-only">Your applications</h2>
        <ListTools
          filters={controls.filters}
          setFilters={controls.setFilters}
          preferences={preferences}
          definitions={definitions}
          canUseCustomFields={canUseCustomFields}
          isSelecting={selection !== null}
          onSelecting={(isSelecting) => {
            setSelection(isSelecting ? nothingSelected(listed) : null);
          }}
        />
        {withheld !== null && (
          <UpgradePrompt entitlement="CustomFields">
            {withheld === "filter"
              ? "This link filters by one of your own fields. That is part of Pro, so this is the list without it."
              : "This link sorts by one of your own fields. That is part of Pro, so this is the usual order."}
          </UpgradePrompt>
        )}
        <FormError
          message={initialPage.problem?.kind === "refused" ? initialPage.problem.text : null}
        />
        <ApplicationsList
          filters={filters}
          controls={controls}
          preferences={preferences}
          definitions={definitions ?? NONE_READ}
          campaigns={campaigns}
          reading={reading}
          accountId={accountId}
          initialPage={initialPage}
          selection={selection}
          onSelection={setSelection}
        />
      </div>
    </QueryClientProvider>
  );
}

import type { Metadata } from "next";

import {
  AddApplicationButton,
  applicationsSearchParams,
  ApplicationsBrowser,
  isNarrowed,
  listCustomFieldDefinitions,
  listFirstPage,
  readViewPreferences,
  ViewPreferencesForm,
  withoutCustomFields,
} from "@/features/applications";
import { dropUnknownScope } from "@/features/campaigns/server";
import { STAGES } from "@/lib/enums";
import { hasEntitlement } from "@/server/dal";

export const metadata: Metadata = { title: "Applications — Jobspect" };

export default async function ApplicationsPage({ searchParams }: PageProps<"/applications">) {
  await dropUnknownScope("/applications", await searchParams);

  // Parsed here and nowhere else: the cache is what lets a Server Component
  // below this one read the same filters without threading them through, and it
  // is only populated by this call.
  const asked = await applicationsSearchParams.parse(searchParams);

  // A link can carry a filter from an account that has the plan to one that does
  // not. The list still opens, without the part it may not use.
  const canUseCustomFields = await hasEntitlement("CustomFields");
  const filters = canUseCustomFields ? asked : withoutCustomFields(asked);

  const [initialPage, preferences, definitions] = await Promise.all([
    listFirstPage(filters),
    readViewPreferences(),
    listCustomFieldDefinitions(),
  ]);

  const empty = initialPage.rows.length === 0 && !isNarrowed(filters);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Applications</h1>
          {/* No count, here or anywhere. The API returns none by design, and a
              count of the rows that happen to be loaded reads as a total. */}
          <p className="text-sm text-muted-foreground">Every application you have recorded.</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Both hidden on the same condition, and the second one matters for a
              reason the first does not: the empty state below carries its own
              call to action, and two links reading "Add application" on one
              screen are heard twice by anybody navigating by link. A list
              filtered down to nothing is not this case - it shows the table, and
              keeps both controls. */}
          {!empty && (
            <>
              <ViewPreferencesForm preferences={preferences} />
              <AddApplicationButton campaignId={filters.campaignId} />
            </>
          )}
        </div>
      </div>

      {empty ? (
        <div className="rounded-lg border border-dashed border-border px-6 py-12 text-center">
          <p className="font-medium text-foreground">No applications yet</p>
          <p className="mt-1 text-sm text-muted-foreground">
            The ones you record will appear here, with their stage, dates and source.
          </p>
          <div className="mt-4 flex justify-center">
            <AddApplicationButton campaignId={filters.campaignId} />
          </div>
        </div>
      ) : (
        <ApplicationsBrowser
          filters={filters}
          preferences={preferences}
          // The union lives behind `server-only`, so the client is handed it
          // rather than importing it.
          stages={STAGES}
          definitions={definitions.kind === "loaded" ? definitions.items : null}
          canUseCustomFields={canUseCustomFields}
          initialPage={initialPage}
        />
      )}
    </div>
  );
}

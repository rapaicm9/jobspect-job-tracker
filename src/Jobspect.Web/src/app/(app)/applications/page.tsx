import type { Metadata } from "next";

import {
  AddApplicationButton,
  applicationsSearchParams,
  ApplicationsBrowser,
  asShown,
  fieldsToShow,
  isNarrowed,
  listComingUp,
  listCustomFieldDefinitions,
  LIST_PAGE,
  LIST_PAGE_ACTION,
  LIST_PAGE_HEADER,
  LIST_PAGE_TITLE,
  listFirstPage,
  NextForYou,
  readViewPreferences,
  unreadPage,
  withoutCustomFields,
  type ComingUp,
} from "@/features/applications";
import { dropUnknownScope, listCampaigns } from "@/features/campaigns/server";
import { todayInZone } from "@/lib/instants";
import { getAccount, hasEntitlement, orUpstreamError, UpstreamError } from "@/server/dal";

export const metadata: Metadata = { title: "Applications — Jobspect" };

export default async function ApplicationsPage({ searchParams }: PageProps<"/applications">) {
  await dropUnknownScope("/applications", await searchParams);

  // Parsed here and nowhere else: the cache is what lets a Server Component
  // below this one read the same filters without threading them through, and it
  // is only populated by this call.
  const asked = asShown(await applicationsSearchParams.parse(searchParams));

  // A link can carry a filter from an account that has the plan to one that does
  // not. The list still opens, without the part it may not use. When nobody could say
  // which this is, nothing is dropped: the API checks again, and a filter that quietly
  // went missing would show a list nobody asked for.
  const entitled = await orUpstreamError(hasEntitlement("CustomFields"));
  const canUseCustomFields = entitled instanceof UpstreamError || entitled;
  const filters = canUseCustomFields ? asked : withoutCustomFields(asked);
  const withheld = canUseCustomFields
    ? null
    : asked.customFieldId !== null
      ? "filter"
      : asked.sortCustomFieldId !== null
        ? "order"
        : null;

  const preferences = await readViewPreferences();

  // Memoised by the shell layout, so these two cost the page nothing. The zone is what
  // decides which day today is, and so what every date on this page is called.
  const [account, campaigns] = await Promise.all([orUpstreamError(getAccount()), listCampaigns()]);
  const unzoned = account instanceof UpstreamError ? account : null;
  const timeZoneId = account instanceof UpstreamError ? null : (account?.timeZoneId ?? null);
  const reading = { today: todayInZone(timeZoneId), timeZoneId };

  const [initialPage, comingUp, definitions] = await Promise.all([
    // Not read without the zone. Every date would be a guess, and being a day out about
    // an interview is worse than saying nothing.
    unzoned === null
      ? listFirstPage(filters, fieldsToShow(preferences, filters.sortCustomFieldId))
      : unreadPage(unzoned),
    unzoned === null
      ? listComingUp(filters.campaignId, reading)
      : ({ kind: "failed" } satisfies ComingUp),
    listCustomFieldDefinitions(),
  ]);

  const empty =
    initialPage.rows.length === 0 && initialPage.problem === null && !isNarrowed(filters);

  return (
    <div data-wide className={LIST_PAGE}>
      <div className={LIST_PAGE_HEADER}>
        <div className={LIST_PAGE_TITLE}>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Applications</h1>
        </div>

        {/* The empty state below carries its own call to action, and two links reading
            "Add application" on one screen are heard twice by anybody navigating by link. */}
        {!empty && (
          <div className={LIST_PAGE_ACTION}>
            <AddApplicationButton campaignId={filters.campaignId} />
          </div>
        )}
      </div>

      {empty ? (
        <div className="rounded-lg border border-dashed border-border px-6 py-12 text-center">
          <p className="font-medium text-foreground">
            {filters.campaignId === null ? "No applications yet" : "Nothing in this campaign yet"}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            The ones you record will appear here, with how far each has got and what is next.
          </p>
          <div className="mt-4 flex justify-center">
            <AddApplicationButton campaignId={filters.campaignId} />
          </div>
        </div>
      ) : (
        <>
          <NextForYou comingUp={comingUp} isListUnread={initialPage.problem?.kind === "unread"} />
          <ApplicationsBrowser
            filters={filters}
            preferences={preferences}
            definitions={definitions.kind === "loaded" ? definitions.items : null}
            canUseCustomFields={canUseCustomFields}
            withheld={withheld}
            campaigns={campaigns}
            reading={reading}
            accountId={account instanceof UpstreamError ? null : (account?.userId ?? null)}
            initialPage={initialPage}
          />
        </>
      )}
    </div>
  );
}

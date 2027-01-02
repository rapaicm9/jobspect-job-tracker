import type { Metadata } from "next";
import { Suspense } from "react";

import {
  applications,
  CustomFieldChartPanel,
  Dashboard,
  nameOf,
  readAccess,
  readGoal,
  readInsights,
  readOverview,
  type Access,
  type InsightsRead,
  type Scope,
} from "@/features/analytics";
import { dropUnknownScope, listCampaigns } from "@/features/campaigns/server";
import { formatDate } from "@/lib/dates";
import { requireSession } from "@/server/dal";
import { Skeleton } from "@/ui/skeleton";

export const metadata: Metadata = { title: "Analytics — Jobspect" };

/** Asks only when the plan says the answer would be more than a refusal. */
async function insightsFor(
  access: Promise<Access>,
  campaignId: string | null,
): Promise<InsightsRead> {
  switch (await access) {
    case "full":
      return readInsights(campaignId);
    case "free":
      return { kind: "locked" };
    case "unknown":
      return { kind: "failed" };
  }
}

interface PeriodProps {
  scope: Scope | null;
  /** Null when they could not be counted. */
  total: number | null;
  /** The earliest applied date, which a free account is not told. */
  since: string | null;
}

/** What the figures cover: which campaign, how many and since when. */
function Period({ scope, total, since }: PeriodProps) {
  const from = formatDate(since);
  const covered =
    total === null || total === 0
      ? null
      : `${applications(total)}${from === null ? "" : ` since ${from}`}.`;

  if (scope !== null) {
    return (
      <p className="text-sm text-foreground tabular-nums">
        {covered === null ? `${nameOf(scope)} only.` : `${nameOf(scope)}: ${covered}`}
      </p>
    );
  }

  return covered === null ? null : (
    <p className="text-sm text-foreground tabular-nums">{covered}</p>
  );
}

export default async function AnalyticsPage({ searchParams }: PageProps<"/analytics">) {
  await requireSession();

  // Read straight rather than through a parser cache: two values, each wanted by
  // one subtree.
  const query = await searchParams;
  await dropUnknownScope("/analytics", query);
  const { campaignId, field } = query;
  const scope = typeof campaignId === "string" ? campaignId : null;
  const wantedField = typeof field === "string" && field !== "" ? field : null;

  // Each of these answers with its own failure, so one that is down costs its
  // own panel and nothing else.
  const entitled = readAccess();
  const [access, goal, overview, insights, campaigns] = await Promise.all([
    entitled,
    readGoal(),
    readOverview(scope),
    insightsFor(entitled, scope),
    // The header reads them too, so this asks for nothing twice.
    listCampaigns(),
  ]);

  const campaign: Scope | null =
    scope === null
      ? null
      : { id: scope, name: campaigns.find(({ id }) => id === scope)?.name ?? null };

  const loaded = insights.kind === "loaded" ? insights.insights : null;
  const counted = overview.kind === "loaded" ? overview.overview.total : null;

  return (
    <div className="flex flex-col gap-6">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">Analytics</h1>
        <p className="text-sm text-muted-foreground">
          How the search is going: where applications stall, and how long each stage takes.
        </p>
        <Period
          scope={campaign}
          total={loaded === null ? counted : loaded.total}
          since={loaded === null ? null : loaded.since}
        />
      </div>

      <Dashboard
        insights={insights}
        overview={overview}
        goal={goal}
        access={access}
        scope={campaign}
      />

      {/* Behind its own boundary: it has to read the definitions before it knows
          which chart to ask for, and nothing above should wait on that. */}
      {access === "full" && insights.kind !== "locked" && (
        <Suspense fallback={<Skeleton className="h-64 w-full" />}>
          <CustomFieldChartPanel field={wantedField} scope={campaign} />
        </Suspense>
      )}
    </div>
  );
}

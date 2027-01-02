import type { Metadata } from "next";
import { Suspense } from "react";

import {
  applications,
  CustomFieldChartPanel,
  GoalPanel,
  InsightsSection,
  OverviewPanel,
  readAccess,
  readGoal,
  readInsights,
  readOverview,
  type Access,
  type Insights,
  type InsightsRead,
} from "@/features/analytics";
import { dropUnknownScope } from "@/features/campaigns/server";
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

/** What the figures cover, which is everything there is unless somebody says so. */
function Period({ insights: { total, since } }: { insights: Insights }) {
  const from = formatDate(since);
  if (total === 0 || from === null) return null;

  return (
    <span className="tabular-nums">
      {" "}
      {applications(total)} since {from}.
    </span>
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
  const [access, goal, overview, insights] = await Promise.all([
    entitled,
    readGoal(),
    readOverview(scope),
    insightsFor(entitled, scope),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">Analytics</h1>
        <p className="text-sm text-muted-foreground">
          How the search is going: where applications stall, and how long each stage takes.
          {insights.kind === "loaded" && <Period insights={insights.insights} />}
        </p>
      </div>

      <GoalPanel read={goal} access={access} />
      <OverviewPanel read={overview} />
      <InsightsSection
        read={insights}
        goal={goal.kind === "loaded" ? goal.goal : null}
        scoped={scope !== null}
      />

      {/* Behind its own boundary: it has to read the definitions before it knows
          which chart to ask for, and nothing above should wait on that. */}
      {access === "full" && insights.kind !== "locked" && (
        <Suspense fallback={<Skeleton className="h-64 w-full" />}>
          <CustomFieldChartPanel field={wantedField} campaignId={scope} />
        </Suspense>
      )}
    </div>
  );
}

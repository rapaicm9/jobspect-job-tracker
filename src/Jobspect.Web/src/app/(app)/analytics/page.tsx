import type { Metadata } from "next";
import { Suspense } from "react";

import {
  applications,
  Dashboard,
  nameOf,
  PageIntro,
  PendingRegion,
  readAccess,
  readGoal,
  readInsights,
  readOverview,
  type Access,
  type InsightsRead,
  type Scope,
} from "@/features/analytics";
import { ALL_CAMPAIGNS_LABEL } from "@/features/campaigns";
import { dropUnknownScope, listCampaigns } from "@/features/campaigns/server";
import { formatDate } from "@/lib/dates";
import { requireSession } from "@/server/dal";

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

  // All of them asked for now, and each answers with its own failure, so one that is
  // down costs its own panel and nothing else.
  const entitled = readAccess();
  const goal = readGoal();
  const insights = insightsFor(entitled, scope);
  // Whoever shows these waits for them, which may be after they have thrown.
  for (const reading of [goal, insights]) reading.catch(() => undefined);

  const [access, overview, campaigns] = await Promise.all([
    entitled,
    readOverview(scope),
    // The header reads them too, so this asks for nothing twice.
    listCampaigns(),
  ]);

  const names = Object.fromEntries(campaigns.map(({ id, name }) => [id, name]));
  const campaign: Scope | null = scope === null ? null : { id: scope, name: names[scope] ?? null };
  const total = overview.kind === "loaded" ? overview.overview.total : null;

  return (
    <div className="flex flex-col gap-6">
      <PageIntro>
        {/* Everything but the date, until the date is known. */}
        <Suspense fallback={<Period scope={campaign} total={total} since={null} />}>
          <MeasuredPeriod scope={campaign} total={total} insights={insights} />
        </Suspense>
      </PageIntro>

      <PendingRegion
        label="Figures"
        param="campaignId"
        drawnFor={scope}
        byDefault={null}
        names={names}
        none={ALL_CAMPAIGNS_LABEL}
        className="flex flex-col gap-6"
      >
        <Dashboard
          access={access}
          overview={overview}
          goal={goal}
          insights={insights}
          scope={campaign}
          field={wantedField}
        />
      </PendingRegion>
    </div>
  );
}

async function MeasuredPeriod({
  scope,
  total,
  insights: reading,
}: Omit<PeriodProps, "since"> & { insights: Promise<InsightsRead> }) {
  const read = await reading;
  if (read.kind !== "loaded") return <Period scope={scope} total={total} since={null} />;

  const { insights } = read;
  return <Period scope={scope} total={insights.total} since={insights.since} />;
}

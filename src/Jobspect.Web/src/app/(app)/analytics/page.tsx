import type { Metadata } from "next";

import { OverviewPanel, readOverview } from "@/features/analytics";
import { requireSession } from "@/server/dal";

export const metadata: Metadata = { title: "Analytics — Jobspect" };

export default async function AnalyticsPage({ searchParams }: PageProps<"/analytics">) {
  await requireSession();

  // Read straight rather than through a parser cache: one value, and threading it
  // is cheaper than a cache nothing else reads.
  const { campaignId } = await searchParams;
  const scope = typeof campaignId === "string" ? campaignId : null;

  const overview = await readOverview(scope);

  return (
    <div className="flex flex-col gap-6">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">Analytics</h1>
        <p className="text-sm text-muted-foreground">
          How the search is going: where applications stall, and how long each stage takes.
        </p>
      </div>

      <OverviewPanel read={overview} />
    </div>
  );
}

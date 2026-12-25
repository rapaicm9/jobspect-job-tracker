import type { Metadata } from "next";

import { CampaignsPanel } from "@/features/campaigns";
import { readCampaigns } from "@/features/campaigns/server";
import { hasEntitlement, requireSession } from "@/server/dal";
import { Panel, PanelUnavailable } from "@/ui/panel";

export const metadata: Metadata = { title: "Campaigns — Jobspect" };

export default async function CampaignSettingsPage() {
  await requireSession();

  const [read, canCreate] = await Promise.all([
    readCampaigns(),
    hasEntitlement("MultipleCampaigns"),
  ]);

  if (read.kind === "failed") {
    return (
      <Panel title="Campaigns">
        <PanelUnavailable subject="Your campaigns" />
      </Panel>
    );
  }

  return <CampaignsPanel campaigns={read.campaigns} canCreate={canCreate} />;
}

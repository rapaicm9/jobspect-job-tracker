import { UpgradePrompt } from "@/features/billing";
import { Badge } from "@/ui/badge";
import { Panel, PanelNote } from "@/ui/panel";

import type { HeldCampaign } from "../campaign";

import { DeleteCampaignButton, NewCampaignButton, RenameCampaignButton } from "./campaign-controls";

export interface CampaignsPanelProps {
  campaigns: HeldCampaign[];
  canCreate: boolean;
}

/**
 * Only opening another is paid. Renaming and deleting are offered whatever the
 * plan: deleting is the one way back to what a free account may hold, and an
 * account that could not would be stuck with campaigns it cannot use.
 */
export function CampaignsPanel({ campaigns, canCreate }: CampaignsPanelProps) {
  const defaultName = campaigns.find((campaign) => campaign.isDefault)?.name ?? "your default";

  return (
    <Panel title="Campaigns" action={canCreate ? <NewCampaignButton /> : undefined}>
      <div className="flex flex-col gap-4">
        <PanelNote>
          A campaign is one job search. Applications go to the default unless you choose another,
          which is why the default can be renamed but not deleted.
        </PanelNote>

        <ul className="divide-y divide-border">
          {campaigns.map((campaign) => (
            <li
              key={campaign.id}
              className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3 first:pt-0 last:pb-0"
            >
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-2 text-sm font-medium break-words text-foreground">
                  <span className="min-w-0 break-words">{campaign.name}</span>
                  {campaign.isDefault && <Badge variant="outline">Default</Badge>}
                </p>
                <p className="text-sm text-muted-foreground">
                  {campaign.applicationCount === 1
                    ? "1 application"
                    : `${String(campaign.applicationCount)} applications`}
                </p>
              </div>

              <div className="flex items-center gap-2">
                <RenameCampaignButton campaign={campaign} />
                {!campaign.isDefault && (
                  <DeleteCampaignButton campaign={campaign} defaultName={defaultName} />
                )}
              </div>
            </li>
          ))}
        </ul>

        {!canCreate && <UpgradePrompt entitlement="MultipleCampaigns" />}
      </div>
    </Panel>
  );
}

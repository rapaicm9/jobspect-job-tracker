"use client";

// The leaves the campaigns panel cannot render itself: each opens a dialog.

import { Button } from "@/ui/button";
import { ConfirmDialog } from "@/ui/confirm-dialog";
import { PanelFormDialog } from "@/ui/panel-form-dialog";

import { deleteCampaign } from "../actions/manage-campaigns";
import type { HeldCampaign } from "../campaign";

import { CampaignForm } from "./campaign-form";

export function NewCampaignButton() {
  return (
    <PanelFormDialog
      triggerLabel="New campaign"
      title="New campaign"
      description="A separate job search, with its own board and figures."
    >
      {(onDone) => <CampaignForm campaign={null} onDone={onDone} />}
    </PanelFormDialog>
  );
}

export function RenameCampaignButton({ campaign }: { campaign: HeldCampaign }) {
  return (
    <PanelFormDialog
      triggerLabel="Rename"
      subject={campaign.name}
      title={`Rename ${campaign.name}`}
      description="Its applications stay where they are."
    >
      {(onDone) => <CampaignForm campaign={campaign} onDone={onDone} />}
    </PanelFormDialog>
  );
}

export interface DeleteCampaignButtonProps {
  campaign: HeldCampaign;
  /** Where its applications go. */
  defaultName: string;
}

export function DeleteCampaignButton({ campaign, defaultName }: DeleteCampaignButtonProps) {
  return (
    <ConfirmDialog
      trigger={
        <Button type="button" variant="destructive" size="sm">
          Delete<span className="sr-only"> {campaign.name}</span>
        </Button>
      }
      title={`Delete ${campaign.name}?`}
      description={
        campaign.applicationCount === 0
          ? "It holds no applications, so nothing else changes."
          : `${countOf(campaign.applicationCount)} will move to ${defaultName}. None are deleted.`
      }
      confirmLabel="Delete campaign"
      pendingLabel="Deleting…"
      onConfirm={async () => {
        const result = await deleteCampaign({ id: campaign.id });
        if (result.kind === "saved") return null;

        return result.kind === "refused"
          ? result.detail
          : "The campaign was not deleted. Nothing was changed.";
      }}
    />
  );
}

function countOf(applications: number): string {
  return applications === 1 ? "Its 1 application" : `Its ${String(applications)} applications`;
}

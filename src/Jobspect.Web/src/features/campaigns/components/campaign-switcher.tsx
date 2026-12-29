"use client";

// A Client Component because it has to know the URL it is rewriting, and a
// layout never receives searchParams - so the header cannot read the scope on
// the server the way a page can.

import { usePathname } from "next/navigation";

import { cn } from "@/lib/utils";
import { NativeSelect } from "@/ui/native-select";

import { useCampaignScope } from "../use-campaign-scope";
import { ALL_CAMPAIGNS_LABEL, isScopedPath } from "../scope";
import type { Campaign } from "../campaign";

export interface CampaignSwitcherProps {
  campaigns: Campaign[];
}

export function CampaignSwitcher({ campaigns }: CampaignSwitcherProps) {
  const pathname = usePathname();
  const [campaignId, setCampaignId, isPending] = useCampaignScope();

  // Nothing to switch. Only creating a campaign is entitled, so most accounts
  // have exactly the one they were given, and a control over it would be a
  // choice with one option. Making another happens in Settings, which is where
  // the affordance for it belongs.
  if (campaigns.length < 2) return null;

  // On Reminders or Settings the scope means nothing, so the control that sets
  // it does not appear there either.
  if (!isScopedPath(pathname)) return null;

  return (
    <div
      className={cn(
        "flex min-w-0 items-center gap-2",
        // The rest of the wordmark's line on a phone, so that what follows starts the
        // next one whatever the campaign is called.
        "max-sm:grow max-sm:basis-[calc(100%-8rem)] max-sm:justify-end",
        isPending && "opacity-60",
      )}
    >
      <label htmlFor="campaign" className="text-sm text-muted-foreground max-sm:sr-only">
        Campaign
      </label>

      {/* A native select rather than a styled menu: it is a short list of
          mutually exclusive contexts, and the platform control is keyboard
          accessible and screen-reader correct without any of that being written
          here. */}
      <NativeSelect
        id="campaign"
        value={campaignId ?? ""}
        onChange={(event) => {
          void setCampaignId(event.target.value === "" ? null : event.target.value);
        }}
      >
        <option value="">{ALL_CAMPAIGNS_LABEL}</option>
        {campaigns.map((campaign) => (
          <option key={campaign.id} value={campaign.id}>
            {campaign.name}
          </option>
        ))}
      </NativeSelect>
    </div>
  );
}

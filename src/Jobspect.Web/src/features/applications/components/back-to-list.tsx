"use client";

// Client-owned because what the list was last asked for is the tab's to know.

import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useEffect, useSyncExternalStore } from "react";

import { withCampaignScope } from "@/features/campaigns";

import { leaveApplication, searchLeft } from "../way-back";

const subscribeToNothing = () => () => undefined;

export interface BackToListProps {
  /** Null when the account could not be read, and then the way back is to all of them. */
  accountId: string | null;
  /** The raw scope off the URL, which the header may have changed since. */
  campaignId: string | null;
  /** The application this leads away from, so that the list can open at it. */
  applicationId?: string;
}

/** Back to the list as it was left, filters and all. */
export function BackToList({ accountId, campaignId, applicationId }: BackToListProps) {
  const search = useSyncExternalStore(
    subscribeToNothing,
    () => (accountId === null ? "" : searchLeft(accountId)),
    () => "",
  );

  // Whichever way it is left, the browser's own included.
  useEffect(() => {
    if (applicationId === undefined) return;
    return () => {
      leaveApplication(applicationId);
    };
  }, [applicationId]);

  return (
    <Link
      href={withCampaignScope(
        search === "" ? "/applications" : `/applications?${search}`,
        campaignId,
      )}
      className="inline-flex min-h-(--target-min) w-fit items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
    >
      <ArrowLeft aria-hidden="true" className="size-4" />
      Back to applications
    </Link>
  );
}

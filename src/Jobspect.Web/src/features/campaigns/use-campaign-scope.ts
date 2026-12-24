"use client";

import { useQueryState } from "nuqs";
import { useCallback, useTransition } from "react";

import { campaignScopeOptions, campaignScopeParsers, withCampaignScope } from "./scope";

/**
 * Reading and writing the campaign scope, shared by the switcher and the palette
 * so both go through one mechanism and one set of options.
 *
 * Null is every campaign at once, which is what the API answers when it is sent
 * none. Setting null takes the parameter out of the URL.
 */
export function useCampaignScope(): [
  string | null,
  (id: string | null) => Promise<URLSearchParams>,
  boolean,
] {
  const [isPending, startTransition] = useTransition();

  const [campaignId, setCampaignId] = useQueryState("campaignId", {
    ...campaignScopeParsers.campaignId,
    ...campaignScopeOptions,
    startTransition,
  });

  return [campaignId, setCampaignId, isPending];
}

/**
 * Turns a destination into one that keeps the current scope, for anything that
 * navigates: the nav, the wordmark, the palette.
 *
 * Read through nuqs rather than `useSearchParams`, so an href updates the moment
 * the switcher fires rather than when its navigation commits.
 */
export function useScopedHref(): (href: string) => string {
  const [campaignId] = useQueryState("campaignId", campaignScopeParsers.campaignId);

  return useCallback((href: string) => withCampaignScope(href, campaignId), [campaignId]);
}

// The client-safe surface. The query that reads campaigns lives in ./server,
// because everything here is imported by Client Components.
export { type Campaign } from "./campaign";
export { CampaignsPanel } from "./components/campaigns-panel";
export { CampaignSwitcher } from "./components/campaign-switcher";
export { campaignNamesInView } from "./names-in-view";
export {
  ALL_CAMPAIGNS_LABEL,
  campaignScopeOptions,
  campaignScopeParsers,
  isScopedPath,
  SCOPED_PATHS,
  withCampaignScope,
} from "./scope";
export { useCampaignScope, useScopedHref } from "./use-campaign-scope";

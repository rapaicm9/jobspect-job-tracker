// Read by the route alone. The Client Components here reach their own slice by
// relative path, so nothing carries `server-only` into the browser.
export { applications } from "./format";
export { nameOf, type Scope } from "./scope";
export { readAccess, type Access } from "./queries/read-access";
export { readGoal, type GoalRead } from "./queries/read-goal";
export { readInsights, type InsightsRead } from "./queries/read-insights";
export { readOverview, type OverviewRead } from "./queries/read-overview";
export { Dashboard } from "./components/dashboard";
export { PageIntro } from "./components/page-intro";
export { PendingRegion } from "./components/pending-region";

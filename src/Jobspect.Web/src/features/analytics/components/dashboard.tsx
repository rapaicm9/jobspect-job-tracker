import { UpgradePrompt } from "@/features/billing";
import { Panel, PanelNote, PanelUnavailable } from "@/ui/panel";

import type { Access } from "../queries/read-access";
import type { GoalRead } from "../queries/read-goal";
import type { InsightsRead } from "../queries/read-insights";
import type { OverviewRead } from "../queries/read-overview";
import type { Scope } from "../scope";

import { BreakdownPanel } from "./breakdown-panel";
import { GoalPanel } from "./goal-panel";
import { OverviewPanel } from "./overview-panel";
import { ProgressPanel } from "./progress-panel";
import { RepliesPanel } from "./replies-panel";
import { TrendPanel } from "./trend-panel";

const INCLUDED = [
  "How far applications get, where they stall, and how they end",
  "Response, interview and offer rates",
  "How long a reply takes, and how long each stage lasts",
  "Applications sent each week",
  "Which sources and work modes get replies",
  "A weekly goal, and how close you are to it",
  "Charts of your own custom fields",
];

/** What the plan would add, said in full rather than left out of the screen. */
function LockedInsights() {
  return (
    <Panel title="Insights">
      <div className="flex flex-col gap-3">
        <PanelNote>Part of Pro. It would show, from what you have already recorded:</PanelNote>
        <ul className="list-disc space-y-1 pl-5 text-sm text-foreground">
          {INCLUDED.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
        <UpgradePrompt entitlement="FullAnalytics" />
      </div>
    </Panel>
  );
}

export interface DashboardProps {
  insights: InsightsRead;
  overview: OverviewRead;
  goal: GoalRead;
  access: Access;
  scope: Scope | null;
}

/**
 * The panels in the order they are wanted: where it stalls, where everything is
 * now, how long an answer takes, and then the effort behind it.
 */
export function Dashboard({ insights: read, overview, goal, access, scope }: DashboardProps) {
  if (read.kind === "loaded" && read.insights.total > 0) {
    const { insights } = read;

    return (
      <>
        <ProgressPanel steps={insights.progress} times={insights.inStage} scope={scope} />
        <OverviewPanel read={overview} scope={scope} />
        <RepliesPanel insights={insights} scope={scope} />
        <TrendPanel points={insights.trend} goalRead={goal} access={access} scope={scope} />
        {/* Each as tall as what is in it, or opening one table stretches both. */}
        <div className="grid items-start gap-6 lg:grid-cols-2">
          <BreakdownPanel title="Source" noun="source" breakdown={insights.sources} scope={scope} />
          <BreakdownPanel
            title="Work mode"
            noun="work mode"
            breakdown={insights.workModes}
            scope={scope}
          />
        </div>
      </>
    );
  }

  // Free and without a goal, it would be a panel about something that cannot be
  // done here. What Pro adds is said in one place.
  const hasGoalPanel = read.kind !== "locked" || goal.kind === "failed" || goal.goal.kind === "set";

  return (
    <>
      <OverviewPanel read={overview} scope={scope} />
      {hasGoalPanel && <GoalPanel read={goal} access={access} scoped={scope !== null} />}
      {read.kind === "locked" ? (
        <LockedInsights />
      ) : (
        <Panel title="Insights">
          {read.kind === "failed" ? (
            <PanelUnavailable subject="Your insights" />
          ) : (
            <PanelNote>
              Nothing to measure yet. These appear once you record an application.
            </PanelNote>
          )}
        </Panel>
      )}
    </>
  );
}

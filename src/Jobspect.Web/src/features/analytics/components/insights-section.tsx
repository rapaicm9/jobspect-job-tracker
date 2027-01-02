import { UpgradePrompt } from "@/features/billing";
import { Panel, PanelNote, PanelUnavailable } from "@/ui/panel";

import type { WeeklyGoal } from "../goal";
import type { InsightsRead } from "../queries/read-insights";

import { BreakdownPanel } from "./breakdown-panel";
import { ProgressPanel } from "./progress-panel";
import { RatesPanel } from "./rates-panel";
import { TimingPanel } from "./timing-panel";
import { TrendPanel } from "./trend-panel";

const INCLUDED = [
  "How far applications get, where they stall, and how they end",
  "Response, interview and offer rates",
  "How long a reply takes, and how long each stage lasts",
  "Applications sent each week",
  "Which sources and work modes you apply to",
  "Charts of your own custom fields",
];

/** What the plan would add, said in full rather than left out of the screen. */
export function LockedInsights() {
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

export interface InsightsSectionProps {
  read: InsightsRead;
  /** Null when it could not be read, which costs the trend its current week. */
  goal: WeeklyGoal | null;
  /** Whether one campaign is being read rather than all of them. */
  scoped: boolean;
}

export function InsightsSection({ read, goal, scoped }: InsightsSectionProps) {
  if (read.kind === "locked") return <LockedInsights />;

  if (read.kind === "failed") {
    return (
      <Panel title="Insights">
        <PanelUnavailable subject="Your insights" />
      </Panel>
    );
  }

  const { insights } = read;

  if (insights.total === 0) {
    return (
      <Panel title="Insights">
        <PanelNote>Nothing to measure yet. These appear once you record an application.</PanelNote>
      </Panel>
    );
  }

  return (
    <>
      <ProgressPanel steps={insights.progress} times={insights.inStage} />
      <TrendPanel points={insights.trend} goal={goal} scoped={scoped} />
      <div className="grid gap-6 lg:grid-cols-2">
        <RatesPanel rates={insights.rates} total={insights.total} />
        <TimingPanel insights={insights} />
        <BreakdownPanel title="Source" noun="source" breakdown={insights.sources} />
        <BreakdownPanel title="Work mode" noun="work mode" breakdown={insights.workModes} />
      </div>
    </>
  );
}

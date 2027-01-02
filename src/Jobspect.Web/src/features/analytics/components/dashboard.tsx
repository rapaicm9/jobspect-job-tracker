import { Suspense } from "react";

import { AddApplicationButton } from "@/features/applications";
import { UpgradePrompt } from "@/features/billing";
import { Panel, PanelNote, PanelUnavailable } from "@/ui/panel";
import { RefreshButton } from "@/ui/refresh-button";
import { Skeleton } from "@/ui/skeleton";

import { countFailures, type Failures } from "../failures";
import type { Access } from "../queries/read-access";
import type { GoalRead } from "../queries/read-goal";
import type { InsightsRead } from "../queries/read-insights";
import type { OverviewRead } from "../queries/read-overview";
import { nameOf, type Scope } from "../scope";

import { BreakdownPanel } from "./breakdown-panel";
import { CustomFieldChartPanel } from "./custom-field-chart-panel";
import { GoalPanel } from "./goal-panel";
import { OverviewPanel } from "./overview-panel";
import { ProgressPanel } from "./progress-panel";
import { RepliesPanel } from "./replies-panel";
import { TrendPanel } from "./trend-panel";

const INCLUDED = [
  "How far applications get, where they stall, and how they end",
  "How many get a reply, and how long it takes",
  "How long each stage lasts",
  "How many you send each week, against a goal you set",
  "Which sources and work modes get replies",
  "Charts of your own custom fields",
];

/** What the plan would add, said in full rather than left out of the screen. */
function LockedInsights({ isEmpty = false }: { isEmpty?: boolean }) {
  return (
    <Panel title="What Pro adds">
      <div className="flex flex-col gap-3">
        <PanelNote>
          {isEmpty
            ? "Once you have recorded applications, Pro shows:"
            : "From what you have already recorded, Pro shows:"}
        </PanelNote>
        <ul className="list-disc space-y-1 pl-5 text-sm text-foreground">
          {INCLUDED.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
        {/* The link alone. The heading has said whose these are. */}
        <UpgradePrompt entitlement="FullAnalytics">{""}</UpgradePrompt>
      </div>
    </Panel>
  );
}

/** Said once, where nothing else on the page is there to be told apart from. */
function NothingLoaded() {
  return (
    <Panel title="Your figures">
      <div className="flex flex-col items-start gap-3">
        <PanelNote>Your analytics could not be loaded. Nothing you recorded has changed.</PanelNote>
        <RefreshButton />
      </div>
    </Panel>
  );
}

function NothingRecorded({ scope }: { scope: Scope | null }) {
  return (
    <div className="rounded-lg border border-dashed border-border px-6 py-12 text-center">
      <p className="font-medium text-foreground">
        {scope === null ? "Nothing to measure yet" : `Nothing in ${nameOf(scope)} yet`}
      </p>
      <p className="mt-1 text-sm text-muted-foreground">
        {scope === null ? "Record your first application" : "Add an application to it"} and this
        page starts filling in.
      </p>
      <div className="mt-4 flex justify-center">
        <AddApplicationButton campaignId={scope?.id ?? null} />
      </div>
    </div>
  );
}

/**
 * A panel whose figures are on their way, as tall as one of an ordinary search is
 * with them, so that nothing under it moves when they come.
 */
function PanelSkeleton({ title, className }: { title: string; className: string }) {
  return (
    <Panel title={title}>
      <Skeleton className={className} />
    </Panel>
  );
}

export interface DashboardProps {
  access: Access;
  overview: OverviewRead;
  /** Started, and waited for only by the panels that show them. */
  goal: Promise<GoalRead>;
  insights: Promise<InsightsRead>;
  scope: Scope | null;
  /** The custom field the address names. */
  field: string | null;
}

/**
 * The panels in the order they are wanted: where it stalls, where everything is
 * now, how long an answer takes, and then the effort behind it.
 *
 * Which ones there are is settled by the plan and the overview, so the page waits
 * for those two. Each of the rest holds up its own panel and nothing else.
 */
export async function Dashboard(props: DashboardProps) {
  const { access, overview, goal, scope } = props;
  const isEmpty = overview.kind === "loaded" && overview.overview.total === 0;

  if (access === "free") {
    const read = await goal;
    if (overview.kind === "failed" && read.kind === "failed") {
      return (
        <>
          <NothingLoaded />
          <LockedInsights />
        </>
      );
    }

    return (
      <>
        {isEmpty ? (
          <NothingRecorded scope={scope} />
        ) : (
          <OverviewPanel read={overview} scope={scope} isAlone={read.kind !== "failed"} />
        )}
        {/* Without a goal it would be a panel about something that cannot be done
            here. What Pro adds is said in one place. */}
        {(read.kind === "failed" || read.goal.kind === "set") && (
          <GoalPanel read={read} access={access} scoped={scope !== null} />
        )}
        <LockedInsights isEmpty={isEmpty} />
      </>
    );
  }

  if (isEmpty) {
    return (
      <>
        <NothingRecorded scope={scope} />
        <Suspense fallback={<PanelSkeleton title="Weekly goal" className="h-7" />}>
          <GoalSlot {...props} />
        </Suspense>
      </>
    );
  }

  return <FullDashboard {...props} />;
}

function FullDashboard({ access, overview, goal, insights, scope, field }: DashboardProps) {
  const failures = () => countFailures([overview, goal, insights]);
  const slot = { access, overview, goal, insights, scope, failures };

  return (
    <>
      <Suspense
        fallback={
          <PanelSkeleton
            title="How far applications got"
            className="h-125 max-lg:h-177 max-sm:h-264"
          />
        }
      >
        <ProgressSlot {...slot} />
      </Suspense>

      {overview.kind === "failed" ? (
        <Suspense fallback={<PanelSkeleton title="Where applications are now" className="h-16" />}>
          <FailedOverview {...slot} />
        </Suspense>
      ) : (
        <OverviewPanel read={overview} scope={scope} />
      )}

      <Suspense
        fallback={<PanelSkeleton title="Replies" className="h-24.5 max-lg:h-29.5 max-sm:h-55" />}
      >
        <RepliesSlot {...slot} />
      </Suspense>

      <Suspense
        fallback={<PanelSkeleton title="Applications a week" className="h-93 max-sm:h-122" />}
      >
        <TrendSlot {...slot} />
      </Suspense>

      <Suspense
        fallback={
          <div className="grid items-start gap-6 lg:grid-cols-2">
            <PanelSkeleton title="Where you found them" className="h-65 max-sm:h-99" />
            <PanelSkeleton title="Work mode" className="h-49 max-sm:h-75" />
          </div>
        }
      >
        <BreakdownSlot {...slot} />
      </Suspense>

      {/* Two reads of its own, one after the other. */}
      {access === "full" && (
        <Suspense fallback={<PanelSkeleton title="Custom field" className="h-41 max-sm:h-58" />}>
          <CustomFieldChartPanel field={field} scope={scope} failures={failures} />
        </Suspense>
      )}
    </>
  );
}

interface SlotProps extends Omit<DashboardProps, "field"> {
  failures: () => Promise<Failures>;
}

/** The insights, where there is something in them to show. */
async function measured(insights: Promise<InsightsRead>) {
  const read = await insights;
  return read.kind === "loaded" && read.insights.total > 0 ? read.insights : null;
}

async function ProgressSlot({ insights: reading, scope, failures }: SlotProps) {
  const read = await reading;
  // The plan was read a moment ago and has changed since.
  if (read.kind === "locked") return <LockedInsights />;

  if (read.kind === "failed") {
    const others = await failures();
    if (others === "all") return <NothingLoaded />;

    return (
      <Panel title="How far applications got">
        <PanelUnavailable subject="Your insights" isAlone={false} />
      </Panel>
    );
  }

  const { insights } = read;
  if (insights.total === 0) {
    return (
      <Panel title="How far applications got">
        <PanelNote>Nothing to measure yet. This appears once you record an application.</PanelNote>
      </Panel>
    );
  }

  return <ProgressPanel steps={insights.progress} times={insights.inStage} scope={scope} />;
}

async function FailedOverview({ overview, scope, failures }: SlotProps) {
  const others = await failures();
  if (others === "all") return null;

  return <OverviewPanel read={overview} scope={scope} isAlone={false} />;
}

async function RepliesSlot({ insights: reading, scope }: SlotProps) {
  const insights = await measured(reading);
  return insights === null ? null : <RepliesPanel insights={insights} scope={scope} />;
}

async function TrendSlot({ insights: reading, goal, access, scope, failures }: SlotProps) {
  const [insights, read] = await Promise.all([measured(reading), goal]);

  if (insights === null) {
    if (read.kind === "failed" && (await failures()) === "all") return null;
    return <GoalPanel read={read} access={access} scoped={scope !== null} />;
  }

  return <TrendPanel points={insights.trend} goalRead={read} access={access} scope={scope} />;
}

async function GoalSlot({ goal, access, scope }: DashboardProps) {
  return <GoalPanel read={await goal} access={access} scoped={scope !== null} />;
}

async function BreakdownSlot({ insights: reading, scope }: SlotProps) {
  const insights = await measured(reading);
  if (insights === null) return null;

  return (
    // Each as tall as what is in it, or opening one table stretches both.
    <div className="grid items-start gap-6 *:min-w-0 lg:grid-cols-2">
      <BreakdownPanel
        title="Where you found them"
        noun="source"
        breakdown={insights.sources}
        scope={scope}
      />
      <BreakdownPanel
        title="Work mode"
        noun="work mode"
        breakdown={insights.workModes}
        scope={scope}
      />
    </div>
  );
}

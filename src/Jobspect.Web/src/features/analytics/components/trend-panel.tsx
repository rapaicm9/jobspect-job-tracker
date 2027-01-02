import { formatDate, formatDayAndMonth } from "@/lib/dates";
import { ChartFrame, FITS_ANYWHERE, OnlyTheLatest, type ChartTable } from "@/ui/charts/chart-frame";
import { OverTime } from "@/ui/charts/charts";
import { Panel, PanelNote } from "@/ui/panel";

import { applications } from "../format";
import type { WeeklyGoal as Goal } from "../goal";
import type { Access } from "../queries/read-access";
import type { GoalRead } from "../queries/read-goal";
import type { Scope } from "../scope";
import { FEWEST_WEEKS_FOR_A_LINE, toTrend, type WeekResponse } from "../trend";

import { ScopeName } from "./scope-name";
import { WeeklyGoal } from "./weekly-goal";

function weekCount(count: number): string {
  return count === 1 ? "1 week" : `${String(count)} weeks`;
}

export interface TrendPanelProps {
  points: WeekResponse[];
  goalRead: GoalRead;
  access: Access;
  scope: Scope | null;
}

export function TrendPanel({ points, goalRead, access, scope }: TrendPanelProps) {
  return (
    <Panel title="Applications a week" action={<ScopeName scope={scope} />}>
      <div className="flex flex-col gap-4">
        <WeeklyGoal read={goalRead} access={access} scoped={scope !== null} isCharted />
        <div className="border-t border-border pt-4">
          <Trend
            points={points}
            goal={goalRead.kind === "loaded" ? goalRead.goal : null}
            scoped={scope !== null}
          />
        </div>
      </div>
    </Panel>
  );
}

interface TrendProps {
  points: WeekResponse[];
  /** Null when it could not be read, which costs the chart its current week. */
  goal: Goal | null;
  scoped: boolean;
}

function Trend({ points, goal, scoped }: TrendProps) {
  const { weeks, recorded, earlier, later } = toTrend(points, goal?.weekStart ?? null);
  const sent = weeks.reduce((sum, { count }) => sum + count, 0);
  const current = weeks.find(({ inProgress }) => inProgress);
  const target = goal?.kind === "set" ? goal.target : null;
  const since = goal?.kind === "set" ? goal.since : null;
  // Zero when it was set before the line starts, or when nobody can say.
  const goalFrom = Math.max(
    0,
    weeks.findIndex(({ weekStarting }) => since !== null && weekStarting >= since),
  );

  if (weeks.length === 0) {
    return <PanelNote>No application has an applied date up to this week.</PanelNote>;
  }

  if (weeks.length < FEWEST_WEEKS_FOR_A_LINE) {
    return (
      <div className="flex flex-col gap-2">
        <p className="flex flex-wrap items-baseline gap-x-2 text-sm text-muted-foreground">
          <span className="text-base font-medium text-foreground tabular-nums">{sent}</span>
          sent over {weekCount(weeks.length)}
          {current !== undefined && `, ${String(current.count)} of them this week`}
        </p>
        <PanelNote>
          A line appears after {FEWEST_WEEKS_FOR_A_LINE} weeks. Fewer than that shows a direction
          that may not be there.
        </PanelNote>
      </div>
    );
  }

  const left = [
    earlier > 0 && `${weekCount(earlier)} further back`,
    later > 0 && `${weekCount(later)} after this one`,
  ].filter((part) => part !== false);

  const table: ChartTable = {
    caption: "Applications sent each week",
    columns: ["Week starting", "Applications"],
    rows: recorded.map(({ weekStarting, count }) => ({
      key: weekStarting,
      cells: [formatDate(weekStarting) ?? weekStarting, String(count)],
    })),
  };

  return (
    <ChartFrame
      summary={`${applications(sent)} sent over ${String(weeks.length)} weeks, at most ${String(Math.max(...weeks.map(({ count }) => count)))} in one.`}
      caption={
        <>
          {current !== undefined && "The last point is this week, which is still going. "}
          {target !== null &&
            scoped &&
            "Your weekly goal covers all campaigns, so it is not drawn against this one. "}
          {target !== null &&
            !scoped &&
            goalFrom > 0 &&
            "The goal line starts in the week you set it. "}
          {left.length > 0 && `Not drawn: ${left.join(", ")}. `}
          The table lists the weeks you applied in.
          {weeks.length > FITS_ANYWHERE && <OnlyTheLatest what="weeks" />}
        </>
      }
      table={table}
    >
      <OverTime
        shape="line"
        unit="applications"
        data={weeks.map(({ weekStarting, count }) => ({
          label: formatDayAndMonth(weekStarting) ?? weekStarting,
          value: count,
        }))}
        reference={
          target === null || scoped
            ? undefined
            : { value: target, label: `Goal ${String(target)}`, from: goalFrom }
        }
      />
    </ChartFrame>
  );
}

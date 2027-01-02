import { formatDate, formatDayAndMonth } from "@/lib/dates";
import { ChartFrame, type ChartTable } from "@/ui/charts/chart-frame";
import { OverTime } from "@/ui/charts/charts";
import { Panel, PanelNote } from "@/ui/panel";

import { applications } from "../format";
import type { WeeklyGoal } from "../goal";
import { FEWEST_WEEKS_FOR_A_LINE, toTrend, type WeekResponse } from "../trend";

function weekCount(count: number): string {
  return count === 1 ? "1 week" : `${String(count)} weeks`;
}

export interface TrendPanelProps {
  points: WeekResponse[];
  goal: WeeklyGoal | null;
  scoped: boolean;
}

export function TrendPanel({ points, goal, scoped }: TrendPanelProps) {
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

  if (weeks.length < FEWEST_WEEKS_FOR_A_LINE) {
    return (
      <Panel title="Applications a week">
        {weeks.length === 0 ? (
          <PanelNote>No application has an applied date up to this week.</PanelNote>
        ) : (
          <div className="flex flex-col gap-2">
            <p className="flex items-baseline gap-2">
              <span className="text-2xl font-semibold text-foreground tabular-nums">{sent}</span>
              <span className="text-sm text-muted-foreground">
                sent over {weekCount(weeks.length)}
                {current !== undefined && `, ${String(current.count)} of them this week`}
              </span>
            </p>
            <PanelNote>
              A line appears after {FEWEST_WEEKS_FOR_A_LINE} weeks. Fewer than that shows a
              direction that may not be there.
            </PanelNote>
          </div>
        )}
      </Panel>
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
    <Panel title="Applications a week">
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
    </Panel>
  );
}

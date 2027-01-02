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

/** "1 week", "50 earlier weeks". */
function weekCount(count: number, which?: "earlier" | "later"): string {
  const kind = which === undefined ? "" : `${which} `;
  return `${String(count)} ${kind}${count === 1 ? "week" : "weeks"}`;
}

function nameOfWeek({ weekStarting }: { weekStarting: string }): string {
  return formatDayAndMonth(weekStarting) ?? weekStarting;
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
  const { weeks, listed, earlier, later } = toTrend(points, goal?.weekStart ?? null);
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
    return <PanelNote>You have no application dated this week or earlier.</PanelNote>;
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
          The chart appears after {FEWEST_WEEKS_FOR_A_LINE} weeks. With fewer, it could show a trend
          that is not there.
        </PanelNote>
      </div>
    );
  }

  const beyond = [
    earlier.length > 0 && weekCount(earlier.length, "earlier"),
    later > 0 && weekCount(later, "later"),
  ].filter((part) => part !== false);

  const most = weeks.reduce((best, week) => (week.count > best.count ? week : best));
  const summary = [
    `${applications(sent)} sent over ${weekCount(weeks.length)}, most in the week of ${nameOfWeek(most)} with ${String(most.count)}.`,
    current !== undefined && `This week so far: ${String(current.count)}.`,
    target !== null && !scoped && `Weekly goal: ${String(target)}.`,
  ]
    .filter((sentence) => sentence !== false)
    .join(" ");

  const toRow = ({ weekStarting, count }: WeekResponse) => ({
    key: weekStarting,
    cells: [formatDate(weekStarting) ?? weekStarting, String(count)],
  });
  const table: ChartTable = {
    caption: "Applications sent each week",
    columns: ["Week starting", "Applications"],
    rows: listed.map(toRow),
    further: {
      name: weekCount(earlier.length, "earlier"),
      rows: earlier.map(toRow),
    },
  };

  return (
    <ChartFrame
      summary={summary}
      caption={
        <>
          Each date is the Monday the week began.
          {current !== undefined && " The hollow point is this week so far."}
          {target !== null &&
            scoped &&
            " Your weekly goal covers all campaigns, so this chart leaves it out."}
          {target !== null &&
            !scoped &&
            goalFrom > 0 &&
            " The goal line starts in the week you set it."}
          {beyond.length > 0 && ` The table also has ${beyond.join(" and ")}.`}
          {weeks.length > FITS_ANYWHERE && <OnlyTheLatest what="weeks" />}
        </>
      }
      table={table}
    >
      <OverTime
        shape="line"
        span="week"
        data={weeks.map(({ weekStarting, count, inProgress }) => ({
          label: nameOfWeek({ weekStarting }),
          value: count,
          isUnfinished: inProgress,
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

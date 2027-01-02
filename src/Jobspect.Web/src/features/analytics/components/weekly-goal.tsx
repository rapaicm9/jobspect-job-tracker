import { PanelNote } from "@/ui/panel";
import { RefreshButton } from "@/ui/refresh-button";

import type { WeeklyGoal as Goal } from "../goal";
import type { Access } from "../queries/read-access";
import type { GoalRead } from "../queries/read-goal";

import { GoalControls } from "./goal-controls";

export interface WeeklyGoalProps {
  read: GoalRead;
  access: Access;
  /** Whether one campaign is being read rather than all of them. */
  scoped: boolean;
  /** Whether it stands over the weekly chart, which draws it too. */
  isCharted?: boolean;
}

/**
 * The goal in a line, with what there is to do about it. Always the whole
 * account's, whichever campaign the rest of the screen is on: a target measured
 * against one campaign is a number nobody set.
 */
export function WeeklyGoal({ read, access, scoped, isCharted = false }: WeeklyGoalProps) {
  return (
    <div
      role="group"
      aria-label="Weekly goal"
      className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3"
    >
      {read.kind === "failed" ? (
        <>
          <PanelNote>
            Your weekly goal could not be loaded{isCharted && ", so it is not in the chart"}.
          </PanelNote>
          <RefreshButton />
        </>
      ) : (
        <>
          <Progress goal={read.goal} scoped={scoped} />
          {/* One element in the same place whether or not there is a goal, so that it
              is still there to say what became of the last one. */}
          <GoalControls
            target={read.goal.kind === "set" ? read.goal.target : null}
            canSet={access !== "free"}
          />
        </>
      )}
    </div>
  );
}

function Progress({ goal, scoped }: { goal: Goal; scoped: boolean }) {
  if (goal.kind === "unset") {
    return (
      <PanelNote>
        Choose how many applications to send each week, and see this week&apos;s count against it.
      </PanelNote>
    );
  }

  const { target, applied } = goal;

  return (
    <p className="flex min-h-7 flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
      <span className="text-base font-medium text-foreground tabular-nums">
        {applied === null ? `${String(target)} a week` : `${String(applied)} of ${String(target)}`}
      </span>
      {applied !== null && (
        <span>
          this week{scoped && " in all campaigns"}
          {applied >= target && ", goal met"}
        </span>
      )}
    </p>
  );
}

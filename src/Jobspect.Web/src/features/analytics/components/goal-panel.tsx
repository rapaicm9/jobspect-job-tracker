import { UpgradePrompt } from "@/features/billing";
import { formatDate } from "@/lib/dates";
import { Panel, PanelNote, PanelUnavailable } from "@/ui/panel";

import type { Access } from "../queries/read-access";
import type { GoalRead } from "../queries/read-goal";

import { GoalControls } from "./goal-controls";

/**
 * Always the whole account, whichever campaign the rest of the screen is on: a
 * target measured against one campaign is a number nobody set.
 */
export function GoalPanel({ read, access }: { read: GoalRead; access: Access }) {
  if (read.kind === "failed") {
    return (
      <Panel title="Weekly goal">
        <PanelUnavailable subject="Your weekly goal" />
      </Panel>
    );
  }

  const { goal } = read;

  if (goal.kind === "unset") {
    return (
      <Panel title="Weekly goal">
        <div className="flex flex-col gap-3">
          <PanelNote>
            Decide how many applications to send each week, and see how far this one has got.
          </PanelNote>
          {access === "free" && (
            <UpgradePrompt entitlement="FullAnalytics">
              Setting a goal is part of Pro.
            </UpgradePrompt>
          )}
          {access !== "free" && <GoalControls target={null} canSet />}
        </div>
      </Panel>
    );
  }

  const { target, applied } = goal;
  const week = formatDate(goal.weekStart);

  return (
    <Panel title="Weekly goal">
      <div className="flex flex-col gap-3">
        {applied === null ? (
          <p className="text-foreground">{target} a week</p>
        ) : (
          <>
            <p className="flex flex-wrap items-baseline gap-x-2">
              <span className="text-2xl font-semibold text-foreground tabular-nums">
                {applied} of {target}
              </span>
              <span className="text-sm text-muted-foreground">
                this week{applied >= target && ", goal met"}
              </span>
            </p>
            {/* Drawn as geometry rather than a styled box: the policy drops a
                style attribute from server HTML. The sentence above says it. */}
            <svg aria-hidden="true" className="h-2 w-full max-w-md rounded-full bg-muted">
              <rect
                width={`${String(Math.min(100, (applied / target) * 100))}%`}
                height="100%"
                className="fill-chart-series"
              />
            </svg>
          </>
        )}

        <PanelNote>
          Across all campaigns{week !== null && `, for the week starting ${week}`}.
        </PanelNote>
        <GoalControls target={target} canSet={access !== "free"} />
      </div>
    </Panel>
  );
}

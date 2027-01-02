import { Panel } from "@/ui/panel";

import { WeeklyGoal, type WeeklyGoalProps } from "./weekly-goal";

/** The goal by itself, where there is no weekly chart for it to sit in. */
export function GoalPanel(props: WeeklyGoalProps) {
  return (
    <Panel title="Weekly goal">
      <WeeklyGoal {...props} />
    </Panel>
  );
}

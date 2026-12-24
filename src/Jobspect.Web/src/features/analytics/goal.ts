/**
 * The account's weekly target. Progress exists only alongside one: with no target
 * the API withholds the count, so there is no number to show and no zero either.
 */
export type WeeklyGoal =
  | { kind: "unset"; weekStart: string }
  | { kind: "set"; weekStart: string; target: number; applied: number | null };

export interface WeeklyGoalResponse {
  target: number | null;
  applied: number | null;
  weekStart: string;
}

export function toWeeklyGoal({ target, applied, weekStart }: WeeklyGoalResponse): WeeklyGoal {
  return target === null
    ? { kind: "unset", weekStart }
    : { kind: "set", weekStart, target, applied };
}

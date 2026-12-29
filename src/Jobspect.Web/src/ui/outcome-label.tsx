import type { Stage, TerminalStage, UnknownStage } from "@/lib/enums";
import { outcomeMeaning } from "@/lib/outcomes";

import { StageChip } from "./stage-chip";

/** An outcome and what it means, for anywhere one is being chosen. */
export function OutcomeLabel({
  outcome,
  from,
}: {
  outcome: TerminalStage;
  from: Stage | UnknownStage;
}) {
  return (
    // The chips are as wide as their names, so the column is what lines the
    // meanings up with each other.
    <span className="grid grid-cols-[5.25rem_auto] items-center gap-2 text-left">
      <StageChip stage={outcome} />
      <span className="text-xs font-normal">{outcomeMeaning(outcome, from)}</span>
    </span>
  );
}

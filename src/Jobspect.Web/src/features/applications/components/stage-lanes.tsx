import {
  ACTIVE_STAGES,
  isActiveStage,
  type ActiveStage,
  type Stage,
  type UnknownStage,
} from "@/lib/enums";
import { cn } from "@/lib/utils";
import { StageChip } from "@/ui/stage-chip";
import { STAGE_FILL } from "@/ui/stage-mark";

// How long the line is, by the lane it ends in. As classes, because the content
// security policy refuses a style.
const REACH: Record<ActiveStage, string | null> = {
  Applied: null,
  Screening: "w-1/4",
  Interview: "w-2/4",
  Offer: "w-3/4",
};

export interface StageLanesProps {
  stage: Stage | UnknownStage;
  pipelineStage: ActiveStage | null;
}

/**
 * How far one application got, drawn across the four lanes.
 *
 * The line runs from Applied to the lane it is in, in that stage's colour. A closed one
 * stops where it was closed, in grey, with its outcome there, so that a page of these
 * shows where a search stalls. What the drawing says is also in words, for whoever
 * cannot see it.
 */
export function StageLanes({ stage, pipelineStage }: StageLanesProps) {
  // Everything has at least been applied for, so that is where one with nothing on
  // record goes.
  const lane = pipelineStage ?? "Applied";
  const reach = REACH[lane];

  return (
    <div className="relative flex h-full items-center">
      <div aria-hidden="true" className="absolute inset-0 grid grid-cols-4">
        {ACTIVE_STAGES.map((each) => (
          <div key={each} className="border-l border-border/60 last:border-r" />
        ))}
      </div>

      <span aria-hidden="true" className="w-(--lane-inset) shrink-0" />
      {reach !== null && (
        // Gives way to the chip where the last lane is too narrow for it, and a high
        // contrast theme drops every background but its own colours.
        <span
          aria-hidden="true"
          className={cn(
            "relative h-0.5 min-w-0 rounded-l-full before:absolute before:-top-0.5 before:left-0 before:size-1.5 before:rounded-full before:bg-inherit forced-colors:bg-[CanvasText]",
            reach,
            isActiveStage(stage) ? STAGE_FILL[stage] : "bg-border-strong",
          )}
        />
      )}
      <span className="relative shrink-0">
        <StageChip stage={stage} />
      </span>
      {!isActiveStage(stage) && pipelineStage !== null && (
        <span className="sr-only"> at {pipelineStage}</span>
      )}
    </div>
  );
}

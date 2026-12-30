import type { ActiveStage } from "@/lib/enums";
import { cn } from "@/lib/utils";

// Spelled out, because Tailwind reads the source for literals.
export const STAGE_FILL: Record<ActiveStage, string> = {
  Applied: "bg-stage-applied",
  Screening: "bg-stage-screening",
  Interview: "bg-stage-interview",
  Offer: "bg-stage-offer",
};

/** The colour a stage has everywhere else, beside its name and never instead of it. */
export function StageMark({ stage, className }: { stage: ActiveStage; className?: string }) {
  return (
    <span
      aria-hidden="true"
      // Raised to the middle of the capitals beside it, whatever size those are.
      className={cn("inline-block size-2 rounded-full align-[0.1em]", STAGE_FILL[stage], className)}
    />
  );
}

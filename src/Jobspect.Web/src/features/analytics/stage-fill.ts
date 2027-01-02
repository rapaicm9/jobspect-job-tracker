import type { ActiveStage, Stage, UnknownStage } from "@/lib/enums";

/** The same colour a stage's chip has everywhere else. */
export const STAGE_FILL: Record<Stage | UnknownStage, string> = {
  Applied: "var(--stage-applied)",
  Screening: "var(--stage-screening)",
  Interview: "var(--stage-interview)",
  Offer: "var(--stage-offer)",
  Accepted: "var(--outcome-accepted)",
  Rejected: "var(--outcome-rejected)",
  Withdrawn: "var(--outcome-withdrawn)",
  Ghosted: "var(--outcome-ghosted)",
  Unknown: "var(--chart-neutral)",
};

/** What a live stage's chip sits on. */
export const STAGE_TINT: Record<ActiveStage, string> = {
  Applied: "var(--stage-applied-surface)",
  Screening: "var(--stage-screening-surface)",
  Interview: "var(--stage-interview-surface)",
  Offer: "var(--stage-offer-surface)",
};

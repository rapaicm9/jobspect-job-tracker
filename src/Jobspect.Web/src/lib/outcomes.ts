import type { Stage, TerminalStage, UnknownStage } from "./enums";

const MEANING: Record<TerminalStage, string> = {
  Accepted: "You took the job",
  Rejected: "They said no",
  Withdrawn: "You pulled out",
  Ghosted: "They stopped replying",
};

/**
 * What an outcome says happened, in the words of the person it happened to.
 *
 * The names alone leave one real question open, which is who said no. It is
 * sharpest at an offer: turning one down is Withdrawn, and Rejected is theirs.
 */
export function outcomeMeaning(outcome: TerminalStage, from: Stage | UnknownStage): string {
  return outcome === "Withdrawn" && from === "Offer" ? "You turned it down" : MEANING[outcome];
}

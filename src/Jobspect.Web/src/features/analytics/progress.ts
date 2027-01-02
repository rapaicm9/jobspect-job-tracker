import {
  ACTIVE_STAGES,
  toStage,
  type ActiveStage,
  type Stage,
  type UnknownStage,
} from "@/lib/enums";

import { FEWEST_FOR_A_SHARE, formatShare, shareOf } from "./format";

/** The response fields this reads. Structural, so the DTO satisfies it. */
export interface StageProgressResponse {
  stage: string;
  reached: number;
  wentFurther: number;
  stillThere: number;
  ended: { outcome: string; count: number }[];
}

export interface EndedCount {
  outcome: Stage | UnknownStage;
  count: number;
}

/**
 * What became of the applications that reached a stage. Everyone who got there is
 * in exactly one of the four counts.
 */
export interface StageProgress {
  stage: ActiveStage;
  reached: number;
  /**
   * Of everything applied to, not of the stage before. An application can skip a
   * stage, so more can reach Interview than Screening, and dividing one by the
   * other would report a conversion above 100%. Null for a search too short for a
   * percentage to mean anything.
   */
  share: number | null;
  /** Nothing goes further than an offer, so there it is the ones accepted. */
  wentFurther: number;
  stillThere: number;
  /** Turned down, or never heard from again. */
  stopped: number;
  /** Ended some other way: the user's own choice, or an outcome not known here. */
  left: number;
  /** How the stopped and the left ended. */
  ended: EndedCount[];
}

/** Turned down, or never heard from again. Withdrawing is the user's own choice. */
export const STOPS = ["Rejected", "Ghosted"] as const satisfies Stage[];

function isStop({ outcome }: EndedCount): boolean {
  return (STOPS as readonly string[]).includes(outcome);
}

function sum(counts: EndedCount[]): number {
  return counts.reduce((total, { count }) => total + count, 0);
}

export function toProgress(stages: StageProgressResponse[], total: number): StageProgress[] {
  return ACTIVE_STAGES.flatMap((stage) => {
    const sent = stages.find((candidate) => candidate.stage === stage);
    if (sent === undefined) return [];

    const all = sent.ended.map(({ outcome, count }) => ({ outcome: toStage(outcome), count }));
    const ended = all.filter(({ outcome }) => outcome !== "Accepted");

    return [
      {
        stage,
        reached: sent.reached,
        share: total < FEWEST_FOR_A_SHARE ? null : shareOf(sent.reached, total),
        wentFurther: sent.wentFurther + sum(all) - sum(ended),
        stillThere: sent.stillThere,
        stopped: sum(ended.filter(isStop)),
        left: sum(ended.filter((count) => !isStop(count))),
        ended,
      },
    ];
  });
}

/** Fewer than this have left a stage, and one more reply could change the answer. */
export const FEWEST_TO_NAME_A_STALL = 5;

export interface Stall {
  stage: ActiveStage;
  stopped: number;
  /** Everyone who is no longer waiting there. */
  settled: number;
  waiting: number;
}

/**
 * The stage that stops the largest share of what gets there, the earlier one on a
 * tie. By share, because every application passes through Applied and a count
 * would name it in nearly every search.
 */
export function findStall(steps: StageProgress[]): Stall | null {
  let worst: Stall | null = null;

  for (const { stage, reached, stillThere, stopped } of steps) {
    const settled = reached - stillThere;
    if (settled < FEWEST_TO_NAME_A_STALL || stopped === 0) continue;

    if (worst === null || stopped / settled > worst.stopped / worst.settled) {
      worst = { stage, stopped, settled, waiting: stillThere };
    }
  }

  return worst;
}

/** The answer in a sentence, or why there is not one yet. */
export function describeStall(steps: StageProgress[], stall: Stall | null): string {
  if (stall !== null) {
    const { stage, stopped, settled, waiting } = stall;
    const found = `${stage} is where the search stalls: ${String(stopped)} of ${String(settled)} stopped there.`;
    if (waiting === 0) return found;

    return `${found} ${String(waiting)} more ${waiting === 1 ? "is" : "are"} still waiting.`;
  }

  if (steps.some(({ stopped }) => stopped > 0)) return "Too few to say where it stalls yet.";

  const waiting = steps.find(({ stage }) => stage === "Applied")?.stillThere ?? null;
  if (waiting === null || waiting === 0) return "Nothing has stopped yet.";

  return `Nothing has stopped yet. ${String(waiting)} ${waiting === 1 ? "is" : "are"} waiting for a first reply.`;
}

/** "22 (39%)". */
export function reachedWithShare({ reached, share }: StageProgress): string {
  const percent = formatShare(share);
  return percent === null ? String(reached) : `${String(reached)} (${percent})`;
}

/** Whether more got to some stage than to the one before it, which looks like a mistake. */
export function skippedAStage(steps: StageProgress[]): boolean {
  return steps.some((step, index) => step.reached > (steps[index - 1]?.reached ?? step.reached));
}

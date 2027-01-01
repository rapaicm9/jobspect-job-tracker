import { isTerminalStage, type Stage, type UnknownStage } from "@/lib/enums";
import { seconds } from "@/lib/rate-limit";

/**
 * What moving an application can answer, on the board and in the list.
 *
 * A union of its own rather than the pipeline's `TransitionResult`, and the
 * difference is one member's payload: that one carries the fresh activity
 * timeline, because the screen that raised it has a timeline to correct. These two
 * do not, and shipping a page of history to a screen that renders none would be a
 * payload crossing the wire for nothing.
 *
 * Returned rather than thrown, for the reason every action here records: Next
 * replaces a thrown server error with a generic message and a digest, so anything
 * the caller has to tell apart has to come back as a value. An illegal move and
 * an outage are the two that matter - one is a fact about this application, the
 * other is worth trying again.
 */
export type MoveOutcome =
  | { kind: "moved" }
  /** The pipeline refused it. `detail` names both stages; show it verbatim. */
  | { kind: "illegal"; detail: string }
  /** Retryable, and never a validation error - nothing about the request is wrong. */
  | { kind: "unavailable" }
  /** Still being written after one re-issue of the same key. */
  | { kind: "in-flight" }
  /** The budget is spent. Retrying now is what keeps it spent. */
  | { kind: "rate-limited"; retryAfterSeconds: number | null }
  | { kind: "failed" };

/**
 * What a move that worked is announced as.
 *
 * Said on screen as well as to a screen reader. On the board the card is in another
 * column by now, and in a long one that is often somewhere nobody is looking.
 *
 * Closing out is worded differently on purpose: the application has left the
 * pipeline rather than moved along it, and "moved to Rejected" would send someone
 * looking for a column that is not there. Accepting is worded differently again, because
 * getting the job is not a thing being cleared away.
 */
export function successFor(subject: string, to: Stage): string {
  if (to === "Accepted") return `You accepted ${subject}.`;

  return isTerminalStage(to) ? `${subject} closed out as ${to}.` : `${subject} moved to ${to}.`;
}

/**
 * What taking a move back is announced as.
 *
 * Closing an application drops the reminders it had, and reopening does not bring
 * them back - they return when one of its dates is next saved. Said here because
 * "undo" promises that nothing was lost, and that would be.
 */
export function undoneFor(subject: string, from: Stage, to: Stage | UnknownStage): string {
  const back = `${subject} is back in ${to}.`;

  return isTerminalStage(from)
    ? `${back} Its reminders stay off until you change one of its dates.`
    : back;
}

/** Whether asking again could end differently, which is when a button to is worth having. */
export function isWorthRetrying(result: MoveOutcome): boolean {
  return result.kind === "unavailable" || result.kind === "in-flight" || result.kind === "failed";
}

/**
 * What to put in front of the user, or null when there is nothing to say.
 *
 * Every sentence starts with the application and what became of it. By the time it
 * is read the card is back where it was, which may be off the screen, so "that
 * move" would be asking somebody to remember which.
 *
 * A function rather than a switch inside a component because every gesture on two
 * screens answers with this union, and the same five sentences written twice is the
 * copy that drifts. `isSeveral` is for a subject that is more than one of them.
 */
export function problemFor(
  result: MoveOutcome,
  subject: string,
  to: Stage,
  { isSeveral = false } = {},
): string | null {
  const stayed = `${subject} ${isSeveral ? "were" : "was"} not ${isTerminalStage(to) ? "closed out" : "moved"}.`;

  switch (result.kind) {
    case "moved":
      return null;

    case "illegal":
      // The server's own sentence, which names both stages. It happens when this
      // tab's board is stale - another tab moved the card, and nothing
      // invalidates a Router Cache across tabs.
      return `${stayed} ${result.detail}`;

    case "unavailable":
      return `${stayed} Jobspect could not save the change just now.`;

    case "in-flight":
      // Not "was not moved", which nobody knows yet.
      return `The change to ${subject} is still being saved. Give it a moment.`;

    case "rate-limited":
      // The one refusal where "try again" is the wrong advice, so it says how
      // long instead whenever the API named a figure.
      return result.retryAfterSeconds === null
        ? `${stayed} Too many changes at once. Wait a moment before moving anything else.`
        : `${stayed} Too many changes at once. Try again in ${seconds(result.retryAfterSeconds)}.`;

    case "failed":
      return `${stayed} Something went wrong while saving it.`;
  }
}

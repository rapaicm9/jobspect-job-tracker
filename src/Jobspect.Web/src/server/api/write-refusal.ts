import "server-only";

import type { ApiFailure, ErrorCode } from "./errors";
import { isLocked } from "./is-locked";
import { passingProblem } from "./passing-problem";

/**
 * How a small write came back, when it was not saved.
 *
 * The settings writes all fail in the same few ways and their forms answer them
 * the same way. The two big application writes keep their own unions, because
 * there the differences are the point.
 */
export type WriteRefusal =
  | { kind: "invalid"; fieldErrors: Record<string, string[]> }
  /** The API's own sentence: a name taken, a limit reached, a value refused. */
  | { kind: "refused"; code: ErrorCode; detail: string }
  | { kind: "locked" }
  /** Still running after one re-issue of its key. Not a failure. */
  | { kind: "in-flight" }
  | { kind: "gone" }
  /** Something that will pass, in words that say what is known. */
  | { kind: "unavailable"; message: string }
  | { kind: "failed" };

export function toWriteRefusal(failure: ApiFailure): WriteRefusal {
  if (isLocked(failure)) return { kind: "locked" };

  const passing = passingProblem(failure);
  if (passing !== null) return { kind: "unavailable", message: passing };

  switch (failure.kind) {
    case "validation":
      return { kind: "invalid", fieldErrors: failure.fieldErrors };

    case "conflict":
    case "limit-reached":
    case "field-error":
      return {
        kind: "refused",
        code: failure.code,
        detail: failure.problem.detail ?? "That was refused.",
      };

    case "idempotency-in-flight":
      return { kind: "in-flight" };

    case "not-found":
      return { kind: "gone" };

    default:
      return { kind: "failed" };
  }
}

import "server-only";

import { tooManyRequests } from "@/lib/rate-limit";

import type { ApiFailure } from "./errors";

/**
 * What to say about a write stopped by something that will pass, or null when
 * the failure is about the write itself.
 *
 * Each says what is actually known. A request that never came back may well have
 * been carried out, so that one does not promise nothing was saved - only that
 * trying again is safe, which the idempotency key or the full replace makes true.
 */
export function passingProblem(failure: ApiFailure): string | null {
  switch (failure.kind) {
    case "rate-limited":
      return tooManyRequests(failure.retryAfterSeconds);

    case "unavailable":
      return "This could not be saved safely just now. Try again in a moment.";

    case "network":
      return "The server could not be reached, so this may not have been saved. It is safe to try again.";

    default:
      return null;
  }
}

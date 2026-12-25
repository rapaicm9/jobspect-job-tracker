import "server-only";

import type { ApiFailure } from "./errors";

/**
 * Whether a refusal means the plan does not include this.
 *
 * Two shapes. The handler names the entitlement in a code; the route policy in
 * front of it refuses first and carries no code at all, which arrives here as a
 * bare 403. A resource that is not the caller's answers 404, so a 403 can mean
 * nothing else.
 */
export function isLocked(failure: ApiFailure): boolean {
  return failure.kind === "entitlement" || (failure.kind === "unknown" && failure.status === 403);
}

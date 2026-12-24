import "server-only";

import type { ApiFailure } from "@/server/api/errors";

/**
 * Whether a refusal means the plan does not include this.
 *
 * Two shapes. The handler names the entitlement in a code; the route policy in
 * front of it refuses first and carries no code at all, which arrives here as a
 * bare 403. These reads name nothing of the caller's, so a 403 on one of them can
 * mean nothing else.
 */
export function isLocked(failure: ApiFailure): boolean {
  return failure.kind === "entitlement" || (failure.kind === "unknown" && failure.status === 403);
}

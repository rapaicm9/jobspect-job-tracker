import "server-only";

import { hasEntitlement, UpstreamError } from "@/server/dal";

/** `unknown` when the plan could not be read, which is neither answer. */
export type Access = "full" | "free" | "unknown";

/**
 * Whether to ask for the paid figures at all. The API decides; this only saves a
 * free account a request that is always refused.
 */
export async function readAccess(): Promise<Access> {
  try {
    return (await hasEntitlement("FullAnalytics")) ? "full" : "free";
  } catch (cause) {
    if (cause instanceof UpstreamError) return "unknown";
    throw cause;
  }
}

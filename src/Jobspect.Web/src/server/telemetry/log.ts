import "server-only";

import { trace } from "@opentelemetry/api";

import type { ApiFailure } from "@/server/api/errors";

import { scrubAddress } from "./scrub";

export type Level = "info" | "warn" | "error";

/**
 * One line of JSON on stdout, tied to the trace it happened in.
 *
 * Flat, and typed so that an object cannot be passed: that is how a request or a
 * response ends up in a log. Nothing a user typed belongs in any of these -
 * not a role, a company, an email or an address with its query.
 */
export function log(
  level: Level,
  event: string,
  fields: Record<string, string | number | boolean | undefined> = {},
): void {
  const span = trace.getActiveSpan()?.spanContext();

  process.stdout.write(
    `${JSON.stringify({
      time: new Date().toISOString(),
      level,
      event,
      traceId: span?.traceId,
      spanId: span?.spanId,
      ...fields,
    })}\n`,
  );
}

/**
 * The failures that say something is wrong, and how badly. The rest are the API
 * doing its job - a field refused, a token aged out - and are only counted.
 */
const LEVELS: Partial<Record<ApiFailure["kind"], Level>> = {
  "chart-unavailable": "warn",
  "client-bug": "error",
  network: "error",
  "rate-limited": "warn",
  "server-fault": "error",
  unavailable: "error",
  unknown: "error",
};

export function logApiFailure(failure: ApiFailure, address: string | null): void {
  const revoked = failure.kind === "session-destroyed" && failure.familyRevoked;
  const level = revoked ? "warn" : LEVELS[failure.kind];
  if (level === undefined) return;

  const problem = "problem" in failure ? failure.problem : undefined;

  log(level, "api.failed", {
    kind: revoked ? "session-revoked" : failure.kind,
    code: "code" in failure ? failure.code : undefined,
    status: problem?.status,
    path: address === null ? undefined : scrubAddress(new URL(address).pathname),
    // The API's own name for the request, which is what its logs are searched by.
    upstreamTraceId: problem?.traceId,
    // Which failure, never its message: that can carry the address it was for.
    cause: failure.kind === "network" ? nameOf(failure.cause) : undefined,
  });
}

function nameOf(cause: unknown): string {
  if (!(cause instanceof Error)) return "unknown";

  const inner: unknown = cause.cause;
  const code = inner instanceof Error && "code" in inner ? inner.code : undefined;
  return typeof code === "string" ? code : cause.name;
}

const reported = new Set<string>();

/** Once per member. The counter says how often; this says which. */
export function logUnknownMember(union: string, value: string): void {
  const key = `${union}:${value}`;
  if (reported.has(key)) return;

  reported.add(key);
  log("warn", "contract.unknown_member", { union, value });
}

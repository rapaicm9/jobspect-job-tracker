import "server-only";

import { metrics, type Counter } from "@opentelemetry/api";

import type { ApiFailure } from "@/server/api/errors";

// Made on first use rather than on import. The metrics API hands out a counter
// that does nothing until a provider is registered, and never swaps it later.
const counters = new Map<string, Counter>();

function counter(name: string, description: string): Counter {
  const existing = counters.get(name);
  if (existing !== undefined) return existing;

  const created = metrics.getMeter("jobspect-web").createCounter(name, { description });
  counters.set(name, created);
  return created;
}

/**
 * By kind and code, which are ours and finite. A rise in `entitlement` means a
 * screen offered something the server refuses; in `cursor-reset`, that lists are
 * changing order under their readers.
 */
export function countApiFailure(failure: ApiFailure): void {
  const code = "code" in failure ? failure.code : undefined;

  counter("jobspect.web.api.failures", "API calls that did not succeed").add(1, {
    kind: failure.kind,
    ...(code === undefined ? {} : { code }),
  });
}

/** The early warning that the contract moved. Named by union, never by value. */
export function countUnknownMember(union: string): void {
  counter("jobspect.web.contract.unknown", "Enum members this build does not know").add(1, {
    union,
  });
}

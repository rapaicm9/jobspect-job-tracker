import "server-only";

import type { Attributes } from "@opentelemetry/api";
import type { ReadableSpan, SpanExporter } from "@opentelemetry/sdk-trace-base";

/**
 * The attributes that may leave this process. Everything else is dropped.
 *
 * An allowlist, because the framework decides what it records and may record
 * more in its next release. A list of things to remove would let the new one out.
 */
const ALLOWED: ReadonlySet<string> = new Set([
  "error.type",
  "http.method",
  "http.route",
  "http.status_code",
  "http.response_time",
  "net.peer.name",
  "net.peer.port",
  "next.page",
  "next.route",
  "next.rsc",
  "next.span_type",
  "session.outcome",
  "session.refresh",
]);

/** Allowed once the parts that can identify anything are gone. */
const ADDRESSES: ReadonlySet<string> = new Set(["http.url"]);

const QUERY = /[?#]\S*/g;
const ID = /[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}/gi;

/**
 * An address as a shape: no query, no ids. A query here can hold a campaign, a
 * filter or an answer somebody typed.
 */
export function scrubAddress(text: string): string {
  return text.replace(QUERY, "").replace(ID, "{id}");
}

export function scrubAttributes(attributes: Attributes): Attributes {
  const kept: Attributes = {};

  for (const [key, value] of Object.entries(attributes)) {
    if (ALLOWED.has(key)) kept[key] = value;
    else if (ADDRESSES.has(key) && typeof value === "string") kept[key] = scrubAddress(value);
  }

  return kept;
}

/**
 * The span as it may be sent.
 *
 * An error's message and stack go too. Either can quote the value it choked on,
 * and the type is enough to find the code.
 */
export function scrubSpan(span: ReadableSpan): ReadableSpan {
  return {
    ...span,
    // Methods and getters live on the class, which a spread does not copy.
    spanContext: () => span.spanContext(),
    duration: span.duration,
    ended: span.ended,
    droppedAttributesCount: span.droppedAttributesCount,
    droppedEventsCount: span.droppedEventsCount,
    droppedLinksCount: span.droppedLinksCount,
    name: scrubAddress(span.name),
    attributes: scrubAttributes(span.attributes),
    status: { code: span.status.code },
    events: span.events.map((event) => {
      const type = event.attributes?.["exception.type"];
      return { ...event, attributes: type === undefined ? {} : { "exception.type": type } };
    }),
    links: span.links.map(({ context }) => ({ context })),
  };
}

/** Wraps the exporter, so there is no route out that skips the scrub. */
export function scrubbing(exporter: SpanExporter): SpanExporter {
  return {
    export: (spans, done) => {
      exporter.export(spans.map(scrubSpan), done);
    },
    forceFlush: () => exporter.forceFlush?.() ?? Promise.resolve(),
    shutdown: () => exporter.shutdown(),
  };
}

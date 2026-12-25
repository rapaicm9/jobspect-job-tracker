import "server-only";

import { SpanStatusCode, trace, type Span } from "@opentelemetry/api";

/** Runs the work inside a span of its own, and ends it however the work ends. */
export async function withSpan<T>(name: string, work: (span: Span) => Promise<T>): Promise<T> {
  return trace.getTracer("jobspect-web").startActiveSpan(name, async (span) => {
    try {
      return await work(span);
    } catch (cause) {
      span.setStatus({ code: SpanStatusCode.ERROR });
      throw cause;
    } finally {
      span.end();
    }
  });
}

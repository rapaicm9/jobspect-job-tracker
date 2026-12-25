import { SpanStatusCode } from "@opentelemetry/api";
import {
  BasicTracerProvider,
  InMemorySpanExporter,
  SimpleSpanProcessor,
} from "@opentelemetry/sdk-trace-base";
import { describe, expect, it } from "vitest";

import { scrubAddress, scrubAttributes, scrubbing } from "@/server/telemetry/scrub";

const ID = "0199aaaa-bbbb-7ccc-8ddd-eeeeffff0000";

describe("scrubAddress", () => {
  it("keeps the shape and drops the query and the ids", () => {
    expect(scrubAddress(`fetch GET http://api/v1/applications/${ID}?q=Acme&n=1`)).toBe(
      "fetch GET http://api/v1/applications/{id}",
    );
  });
});

describe("scrubAttributes", () => {
  it("drops anything it has not been told about", () => {
    expect(
      scrubAttributes({ "http.route": "/board", "http.target": "/board?x=1", "new.thing": "Acme" }),
    ).toEqual({ "http.route": "/board" });
  });
});

describe("scrubbing", () => {
  it("leaves a span its identity and takes everything that could quote a value", () => {
    const memory = new InMemorySpanExporter();
    const provider = new BasicTracerProvider({
      spanProcessors: [new SimpleSpanProcessor(scrubbing(memory))],
    });

    const span = provider.getTracer("test").startSpan(`GET /applications/${ID}`, {
      attributes: { "http.url": `http://api/${ID}?role=Engineer`, "http.status_code": 500 },
    });
    span.recordException(new TypeError("Engineer at Acme is not a function"));
    span.setStatus({ code: SpanStatusCode.ERROR, message: "Engineer at Acme" });
    span.end();

    const [sent] = memory.getFinishedSpans();
    expect(sent?.spanContext().traceId).toBe(span.spanContext().traceId);
    expect(sent?.name).toBe("GET /applications/{id}");
    expect(sent?.attributes).toEqual({ "http.url": "http://api/{id}", "http.status_code": 500 });
    expect(sent?.events[0]?.attributes).toEqual({ "exception.type": "TypeError" });
    expect(sent?.duration).toBeDefined();
    expect(JSON.stringify([sent?.status, sent?.events, sent?.attributes])).not.toContain("Acme");
  });
});

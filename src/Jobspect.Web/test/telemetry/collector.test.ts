import { describe, expect, it } from "vitest";

import { readCollector } from "@/server/telemetry/collector";

describe("readCollector", () => {
  it("is null when nothing says where to send", () => {
    expect(readCollector("traces", {})).toBeNull();
    expect(readCollector("traces", { OTEL_EXPORTER_OTLP_ENDPOINT: " " })).toBeNull();
  });

  it("reads the address, the key and the format", () => {
    expect(
      readCollector("metrics", {
        OTEL_EXPORTER_OTLP_ENDPOINT: "https://localhost:21158/",
        OTEL_EXPORTER_OTLP_HEADERS: "x-otlp-api-key=abc%3D=,other=1",
        OTEL_EXPORTER_OTLP_PROTOCOL: "http/protobuf",
      }),
    ).toEqual({
      url: "https://localhost:21158/v1/metrics",
      headers: { "x-otlp-api-key": "abc==", other: "1" },
      json: false,
    });
  });
});

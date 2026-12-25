import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { classify } from "@/server/api/errors";
import { logApiFailure, logUnknownMember } from "@/server/telemetry/log";

const ID = "0199aaaa-bbbb-7ccc-8ddd-eeeeffff0000";
const ADDRESS = `http://api.test/api/v1/applications/${ID}?customFieldValue=Acme`;

let lines: string[];

beforeEach(() => {
  lines = [];
  vi.spyOn(process.stdout, "write").mockImplementation((chunk) => {
    lines.push(String(chunk));
    return true;
  });
});
afterEach(() => {
  vi.restoreAllMocks();
});

const only = () => JSON.parse(lines[0] ?? "null") as Record<string, unknown>;

describe("logApiFailure", () => {
  it("names the call by its shape, and the API's own trace", () => {
    logApiFailure(
      classify(500, { status: 500, detail: "Engineer at Acme", traceId: "00-2c02-01" }),
      ADDRESS,
    );

    expect(lines).toHaveLength(1);
    expect(only()).toMatchObject({
      level: "error",
      event: "api.failed",
      kind: "server-fault",
      status: 500,
      path: "/api/v1/applications/{id}",
      upstreamTraceId: "00-2c02-01",
    });
    expect(lines[0]).not.toContain("Acme");
    expect(lines[0]).toMatch(/\}\n$/);
  });

  it("says nothing when the API is only doing its job", () => {
    logApiFailure(classify(422, { errors: { role: ["A role is required."] } }), ADDRESS);
    logApiFailure(classify(401, null), ADDRESS);
    logApiFailure(classify(404, { status: 404, code: "application.not_found" }), ADDRESS);

    expect(lines).toEqual([]);
  });

  it("reports a revoked session, which is somebody replaying a token", () => {
    logApiFailure(classify(401, { status: 401, code: "refresh_token.reuse_detected" }), ADDRESS);

    expect(only()).toMatchObject({ level: "warn", kind: "session-revoked" });
  });

  it("gives a lost connection its code and not its message", () => {
    const cause = new TypeError("fetch failed for Acme", {
      cause: Object.assign(new Error("connect 10.0.0.1"), { code: "ECONNREFUSED" }),
    });

    logApiFailure({ kind: "network", cause }, ADDRESS);

    expect(only()).toMatchObject({ kind: "network", cause: "ECONNREFUSED" });
    expect(lines[0]).not.toContain("Acme");
  });
});

describe("logUnknownMember", () => {
  it("says it once per member rather than once per row", () => {
    logUnknownMember("Stage", "Shortlisted");
    logUnknownMember("Stage", "Shortlisted");
    logUnknownMember("Stage", "Parked");

    expect(lines).toHaveLength(2);
  });
});

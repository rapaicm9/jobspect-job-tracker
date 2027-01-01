import { describe, expect, it, vi } from "vitest";

import {
  describeRow,
  toApplicationRow,
  type ApplicationSummary,
} from "@/features/applications/to-application-row";

function aSummary(overrides: Partial<ApplicationSummary> = {}): ApplicationSummary {
  return {
    id: "a2a0b7ec-0f0c-4a55-9f0f-2c0b2f2f0a11",
    campaignId: "b3b1c8fd-1f1d-4b66-8f1f-3d1c3f3f1b22",
    role: "Frontend Engineer",
    companyName: "Acme",
    stage: "Interview",
    pipelineStage: "Interview",
    appliedDate: "2026-08-01",
    applicationDeadline: "2026-08-20",
    offerDecisionDeadline: "2026-08-28",
    nextInterview: { scheduledAt: "2026-08-21T09:30:00Z", type: "Technical" },
    lastInterview: { scheduledAt: "2026-08-14T09:30:00Z", type: "PhoneScreen" },
    source: "LinkedIn",
    compensation: { amount: 65000, currency: "GBP" },
    location: "London",
    workMode: "Hybrid",
    customFields: { f1: "Platform" },
    ...overrides,
  };
}

describe("toApplicationRow", () => {
  it("carries every column the screen renders", () => {
    expect(toApplicationRow(aSummary())).toEqual({
      id: "a2a0b7ec-0f0c-4a55-9f0f-2c0b2f2f0a11",
      campaignId: "b3b1c8fd-1f1d-4b66-8f1f-3d1c3f3f1b22",
      role: "Frontend Engineer",
      companyName: "Acme",
      stage: "Interview",
      pipelineStage: "Interview",
      appliedDate: "2026-08-01",
      applicationDeadline: "2026-08-20",
      offerDecisionDeadline: "2026-08-28",
      nextInterview: { scheduledAt: "2026-08-21T09:30:00Z", type: "Technical" },
      lastInterview: { scheduledAt: "2026-08-14T09:30:00Z", type: "PhoneScreen" },
      source: "LinkedIn",
      compensation: { amount: 65000, currency: "GBP" },
      location: "London",
      workMode: "Hybrid",
      customFields: { f1: "Platform" },
    });
  });

  it("keeps the raw dates rather than formatting them", () => {
    // The cell renders both: the label for a reader and this for `<time>`. A
    // mapper that formatted here would have thrown the machine-readable one away.
    expect(toApplicationRow(aSummary()).appliedDate).toBe("2026-08-01");
  });

  it("passes nulls through untouched", () => {
    const row = toApplicationRow(
      aSummary({
        companyName: null,
        applicationDeadline: null,
        nextInterview: null,
        lastInterview: null,
        source: null,
        compensation: null,
        location: null,
        workMode: null,
      }),
    );

    expect(row).toMatchObject({
      companyName: null,
      applicationDeadline: null,
      nextInterview: null,
      lastInterview: null,
      source: null,
      compensation: null,
      location: null,
      workMode: null,
    });
  });

  it("keeps a row whose stage this build does not know", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);

    // Losing an application off the list is worse than showing an unfamiliar
    // word, so an unrecognised stage becomes Unknown rather than a thrown error.
    expect(toApplicationRow(aSummary({ stage: "Onboarding" })).stage).toBe("Unknown");

    warn.mockRestore();
  });

  it("treats an unrecognised work mode as absent", () => {
    expect(toApplicationRow(aSummary({ workMode: "Underwater" })).workMode).toBeNull();
  });

  it("keeps how far a closed one got apart from how it ended", () => {
    const row = toApplicationRow(aSummary({ stage: "Rejected", pipelineStage: "Interview" }));

    expect(row).toMatchObject({ stage: "Rejected", pipelineStage: "Interview" });
  });

  it("puts nothing on the pipeline that is not on it", () => {
    // No record of the move, an outcome, and a stage from a later version of the API.
    for (const pipelineStage of [null, "Rejected", "Onboarding"]) {
      expect(toApplicationRow(aSummary({ pipelineStage })).pipelineStage).toBeNull();
    }
  });

  it("keeps an interview of a kind this build does not know", () => {
    const nextInterview = { scheduledAt: "2026-08-21T09:30:00Z", type: "Panel" };

    // Missing one is worse than not saying what it is.
    expect(toApplicationRow(aSummary({ nextInterview })).nextInterview).toEqual({
      scheduledAt: "2026-08-21T09:30:00Z",
      type: null,
    });
  });
});

describe("describeRow", () => {
  it("names the company when there is one", () => {
    expect(describeRow(toApplicationRow(aSummary()))).toBe("Frontend Engineer at Acme");
    expect(describeRow(toApplicationRow(aSummary({ companyName: null })))).toBe(
      "Frontend Engineer",
    );
  });
});

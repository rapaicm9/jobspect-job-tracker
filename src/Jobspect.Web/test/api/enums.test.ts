import { afterEach, describe, expect, it, vi } from "vitest";

import {
  ACTIVE_STAGES,
  STAGES,
  TERMINAL_STAGES,
  isActiveStage,
  isTerminalStage,
  setUnknownMemberReporter,
  toEntitlement,
  toInterviewType,
  toStage,
  toWorkMode,
} from "@/lib/enums";

afterEach(() => {
  vi.restoreAllMocks();
  setUnknownMemberReporter(() => undefined);
});

describe("stage sets", () => {
  it("keeps the pipeline order the board and funnel read", () => {
    expect(ACTIVE_STAGES).toEqual(["Applied", "Screening", "Interview", "Offer"]);
  });

  it("joins active then terminal, without overlap", () => {
    expect(STAGES).toEqual([...ACTIVE_STAGES, ...TERMINAL_STAGES]);
    expect(new Set(STAGES).size).toBe(STAGES.length);
  });

  it("splits active from terminal", () => {
    expect(isActiveStage("Offer")).toBe(true);
    expect(isActiveStage("Ghosted")).toBe(false);
    expect(isTerminalStage("Withdrawn")).toBe(true);
    expect(isTerminalStage("Applied")).toBe(false);
  });
});

describe("toStage", () => {
  it("passes a known stage through", () => {
    expect(toStage("Screening")).toBe("Screening");
  });

  // The board renders this as a fifth muted column. Throwing would take out a
  // page because the server added a stage; returning null would lose the row.
  it("degrades an unknown stage instead of throwing", () => {
    expect(toStage("Onboarding")).toBe("Unknown");
    expect(toStage(null)).toBe("Unknown");
    expect(toStage(undefined)).toBe("Unknown");
  });

  it("says which union met a member it does not know, and says nothing of an absent one", () => {
    const report = vi.fn();
    setUnknownMemberReporter(report);

    toStage("Shortlisted");
    toWorkMode("Submarine");
    toWorkMode(null);
    toWorkMode("Remote");

    expect(report.mock.calls).toEqual([
      ["Stage", "Shortlisted"],
      ["WorkMode", "Submarine"],
    ]);
  });
});

describe("the other guards", () => {
  it("return null rather than a fallback member", () => {
    expect(toWorkMode("Remote")).toBe("Remote");
    expect(toWorkMode("Lunar")).toBeNull();
    expect(toWorkMode(null)).toBeNull();
  });

  it("carry the casings that travel verbatim", () => {
    // The API applies no naming policy, so an initialism keeps the casing the
    // member was declared with and guessing at a tidier one finds nothing.
    expect(toInterviewType("HrInterview")).toBe("HrInterview");
    expect(toInterviewType("HRInterview")).toBeNull();
  });

  it("cover entitlements even though the contract does not name them", () => {
    expect(toEntitlement("MultipleCampaigns")).toBe("MultipleCampaigns");
    expect(toEntitlement("Everything")).toBeNull();
  });
});

import { describe, expect, it } from "vitest";

import { nextDateOf, ownDatesOf, type Reading } from "@/features/applications/next-date";
import type { ApplicationRow } from "@/features/applications/to-application-row";

const READING: Reading = { today: "2026-08-19", timeZoneId: "UTC" };

function aRow(overrides: Partial<ApplicationRow> = {}): ApplicationRow {
  return {
    id: "a1",
    campaignId: "c1",
    role: "Frontend Engineer",
    companyName: "Acme",
    stage: "Applied",
    pipelineStage: "Applied",
    appliedDate: "2026-08-01",
    applicationDeadline: null,
    offerDecisionDeadline: null,
    nextInterview: null,
    source: null,
    compensation: null,
    location: null,
    workMode: null,
    ...overrides,
  };
}

function interviewOn(scheduledAt: string, overrides: Partial<ApplicationRow> = {}): ApplicationRow {
  return aRow({
    stage: "Interview",
    nextInterview: { scheduledAt, type: "Technical" },
    ...overrides,
  });
}

function label(row: ApplicationRow, reading = READING): string | undefined {
  return nextDateOf(row, reading)?.label;
}

describe("nextDateOf", () => {
  it("says an interview by how near it is", () => {
    expect(label(interviewOn("2026-08-19T15:00:00Z"))).toBe("Interview today");
    expect(label(interviewOn("2026-08-20T09:30:00Z"))).toBe("Interview tomorrow");
    expect(label(interviewOn("2026-08-22T09:30:00Z"))).toBe("Interview in 3 days");
    expect(label(interviewOn("2026-08-23T09:30:00Z"))).toBe("Interview 23 Aug");

    expect(nextDateOf(interviewOn("2026-08-22T09:30:00Z"), READING)?.pressing).toBe(true);
    expect(nextDateOf(interviewOn("2026-08-23T09:30:00Z"), READING)?.pressing).toBe(false);
  });

  it("counts the days where the account is", () => {
    // Half past midnight on the 21st in Sydney, and still the 20th in UTC.
    const row = interviewOn("2026-08-20T14:30:00Z");

    expect(label(row)).toBe("Interview tomorrow");
    expect(label(row, { today: "2026-08-19", timeZoneId: "Australia/Sydney" })).toBe(
      "Interview in 2 days",
    );
  });

  it("says when a posting closes however far off that is", () => {
    // The board says it only once it is near. A column of next dates has to have it.
    expect(label(aRow({ applicationDeadline: "2026-08-20" }))).toBe("Closes tomorrow");
    expect(nextDateOf(aRow({ applicationDeadline: "2026-09-11" }), READING)).toEqual({
      date: "2026-09-11",
      label: "Closes 11 Sept",
      pressing: false,
    });
  });

  it("drops a date once the stage it belonged to has passed", () => {
    // The row keeps both, and neither is next any more.
    const row = aRow({
      stage: "Screening",
      applicationDeadline: "2026-08-20",
      offerDecisionDeadline: "2026-08-21",
    });

    expect(nextDateOf(row, READING)).toBeNull();
    expect(nextDateOf({ ...row, stage: "Rejected" }, READING)).toBeNull();
  });

  it("takes the soonest, and an interview before a date that ends the same day", () => {
    const offer = { stage: "Offer", offerDecisionDeadline: "2026-08-21" } as const;

    expect(label(interviewOn("2026-08-20T09:30:00Z", offer))).toBe("Interview tomorrow");
    expect(label(interviewOn("2026-08-21T17:00:00Z", offer))).toBe("Interview in 2 days");
    expect(label(interviewOn("2026-08-22T09:30:00Z", offer))).toBe("Decide by 21 Aug");
  });

  it("forgets a posting that has closed and not a decision that is owed", () => {
    expect(nextDateOf(aRow({ applicationDeadline: "2026-08-18" }), READING)).toBeNull();

    const owed = aRow({ stage: "Offer", offerDecisionDeadline: "2026-08-18" });
    expect(label(owed)).toBe("Decision was due 18 Aug");
    // Unless something is still ahead of it.
    expect(
      label({ ...owed, nextInterview: { scheduledAt: "2026-08-25T09:00:00Z", type: null } }),
    ).toBe("Interview 25 Aug");
  });
});

describe("ownDatesOf", () => {
  it("lists what the user has to turn up to or answer, soonest first", () => {
    const rows = [
      aRow({ id: "closes", applicationDeadline: "2026-08-20" }),
      aRow({
        id: "offer",
        role: "Staff Engineer",
        companyName: "Stripe",
        stage: "Offer",
        offerDecisionDeadline: "2026-08-24",
      }),
      interviewOn("2026-08-26T14:00:00Z", { id: "later", companyName: null }),
      interviewOn("2026-08-20T10:30:00Z", { id: "sooner" }),
    ];

    // Not the posting: the application is already in, so nobody has to do anything.
    expect(ownDatesOf(rows, READING)).toEqual([
      {
        applicationId: "sooner",
        dateTime: "2026-08-20T10:30:00Z",
        when: "Tomorrow, 10:30",
        what: "Technical interview: Frontend Engineer at Acme",
      },
      {
        applicationId: "offer",
        dateTime: "2026-08-24",
        when: "Mon 24 Aug",
        what: "Decide on the offer: Staff Engineer at Stripe",
      },
      {
        applicationId: "later",
        dateTime: "2026-08-26T14:00:00Z",
        when: "Wed 26 Aug, 14:00",
        what: "Technical interview: Frontend Engineer",
      },
    ]);
  });

  it("finds an interview behind a posting that closes first", () => {
    const row = aRow({
      applicationDeadline: "2026-08-20",
      nextInterview: { scheduledAt: "2026-08-25T09:00:00Z", type: "PhoneScreen" },
    });

    expect(ownDatesOf([row], READING).map(({ what }) => what)).toEqual([
      "Phone screen: Frontend Engineer at Acme",
    ]);
  });

  it("gives an offer with an interview both of its dates", () => {
    const row = interviewOn("2026-08-19T16:00:00Z", {
      stage: "Offer",
      offerDecisionDeadline: "2026-08-19",
    });

    expect(ownDatesOf([row], READING).map(({ when }) => when)).toEqual(["Today, 16:00", "Today"]);
  });

  it("leaves out what has gone and what is closed", () => {
    const rows = [
      aRow({ stage: "Offer", offerDecisionDeadline: "2026-08-18" }),
      interviewOn("2026-08-20T10:30:00Z", { stage: "Withdrawn" }),
    ];

    expect(ownDatesOf(rows, READING)).toEqual([]);
  });

  it("reads the hour where the account is", () => {
    const [found] = ownDatesOf([interviewOn("2026-08-20T10:30:00Z")], {
      today: "2026-08-20",
      timeZoneId: "America/New_York",
    });

    expect(found?.when).toBe("Today, 06:30");
  });
});

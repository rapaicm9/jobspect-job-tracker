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
    lastInterview: null,
    source: null,
    compensation: null,
    location: null,
    workMode: null,
    customFields: {},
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
    expect(label(interviewOn("2026-08-23T09:30:00Z"))).toBe("Interview 23\u00a0Aug");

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
    // Nor pressed however near, because the application is already in.
    expect(nextDateOf(aRow({ applicationDeadline: "2026-08-20" }), READING)?.pressing).toBe(false);
    expect(nextDateOf(aRow({ applicationDeadline: "2026-09-11" }), READING)).toEqual({
      date: "2026-09-11",
      label: "Closes 11\u00a0Sept",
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
    expect(label(interviewOn("2026-08-22T09:30:00Z", offer))).toBe("Decide by 21\u00a0Aug");
  });

  it("forgets a posting that has closed and not a decision that is owed", () => {
    expect(nextDateOf(aRow({ applicationDeadline: "2026-08-18" }), READING)).toBeNull();

    const owed = aRow({ stage: "Offer", offerDecisionDeadline: "2026-08-18" });
    expect(label(owed)).toBe("Was due 18\u00a0Aug");
    // Unless something is still ahead of it.
    expect(
      label({ ...owed, nextInterview: { scheduledAt: "2026-08-25T09:00:00Z", type: null } }),
    ).toBe("Interview 25\u00a0Aug");
  });
});

function interviewedOn(scheduledAt: string, overrides: Partial<ApplicationRow> = {}) {
  return aRow({
    stage: "Interview",
    lastInterview: { scheduledAt, type: "Technical" },
    ...overrides,
  });
}

describe("an interview that has been", () => {
  it("is said on the row for as long as it has no result, and quietly", () => {
    expect(label(interviewedOn("2026-08-19T08:00:00Z"))).toBe("Interviewed today");
    expect(label(interviewedOn("2026-08-18T08:00:00Z"))).toBe("Interviewed yesterday");
    expect(nextDateOf(interviewedOn("2026-06-01T08:00:00Z"), READING)).toEqual({
      date: "2026-06-01T08:00:00Z",
      label: "Interviewed 1\u00a0Jun",
      pressing: false,
    });
  });

  it("gives way to anything still ahead, and to a decision that is owed", () => {
    const interviewed = interviewedOn("2026-08-18T08:00:00Z", { stage: "Offer" });

    expect(label({ ...interviewed, offerDecisionDeadline: "2026-08-25" })).toBe(
      "Decide by 25\u00a0Aug",
    );
    expect(label({ ...interviewed, offerDecisionDeadline: "2026-08-17" })).toBe(
      "Was due 17\u00a0Aug",
    );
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
        brief: "Technical, Acme",
      },
      {
        applicationId: "offer",
        dateTime: "2026-08-24",
        when: "By Mon\u00a024\u00a0Aug",
        what: "Decide on the offer: Staff Engineer at Stripe",
        brief: "Offer, Stripe",
      },
      {
        applicationId: "later",
        dateTime: "2026-08-26T14:00:00Z",
        when: "Wed\u00a026\u00a0Aug, 14:00",
        what: "Technical interview: Frontend Engineer",
        // With no company to tell it by, the role.
        brief: "Technical, Frontend Engineer",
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

  it("leads with what has gone and is still owed: answers first, then results", () => {
    const rows = [
      interviewOn("2026-08-20T10:30:00Z", { id: "ahead" }),
      interviewedOn("2026-08-13T09:00:00Z", { id: "interviewed" }),
      aRow({
        id: "late",
        role: "Head of Product",
        stage: "Offer",
        offerDecisionDeadline: "2026-08-18",
      }),
    ];

    expect(ownDatesOf(rows, READING)).toMatchObject([
      {
        applicationId: "late",
        dateTime: "2026-08-18",
        when: "Was due 18\u00a0Aug",
        what: "Answer the offer: Head of Product at Acme",
        brief: "Offer, Acme",
      },
      {
        applicationId: "interviewed",
        dateTime: "2026-08-13T09:00:00Z",
        when: "Interviewed 13\u00a0Aug",
        what: "Record how it went: Frontend Engineer at Acme",
        brief: "Acme",
      },
      { applicationId: "ahead", when: "Tomorrow, 10:30" },
    ]);
  });

  it("stops asking how an interview went after a week", () => {
    const shown = (scheduledAt: string) => ownDatesOf([interviewedOn(scheduledAt)], READING);

    expect(shown("2026-08-12T00:30:00Z")).toHaveLength(1);
    expect(shown("2026-08-11T23:30:00Z")).toEqual([]);
  });

  it("keeps a place for what is next, however much is owed", () => {
    const owed = [14, 15, 16, 17].map((day) =>
      interviewedOn(`2026-08-${String(day)}T09:00:00Z`, { id: String(day) }),
    );
    const ids = (rows: ApplicationRow[]) =>
      ownDatesOf(rows, READING).map(({ applicationId }) => applicationId);

    expect(ids([...owed, interviewOn("2026-08-25T09:00:00Z", { id: "ahead" })])).toEqual([
      "14",
      "15",
      "ahead",
    ]);
    expect(ids(owed)).toEqual(["14", "15", "16"]);
  });

  it("gives a decision no hour, and says by when", () => {
    const when = (offerDecisionDeadline: string) =>
      ownDatesOf([aRow({ stage: "Offer", offerDecisionDeadline })], READING)[0]?.when;

    expect(when("2026-08-19")).toBe("Today");
    expect(when("2026-08-20")).toBe("By tomorrow");
    expect(when("2026-08-23")).toBe("By Sun\u00a023\u00a0Aug");
  });

  it("leaves out what is closed", () => {
    expect(
      ownDatesOf([interviewOn("2026-08-20T10:30:00Z", { stage: "Withdrawn" })], READING),
    ).toEqual([]);
  });

  it("reads the hour where the account is", () => {
    const [found] = ownDatesOf([interviewOn("2026-08-20T10:30:00Z")], {
      today: "2026-08-20",
      timeZoneId: "America/New_York",
    });

    expect(found?.when).toBe("Today, 06:30");
  });
});

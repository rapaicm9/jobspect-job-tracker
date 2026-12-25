import { describe, expect, it } from "vitest";

import { describeReminder, groupByDay, toReminder } from "@/features/reminders/reminder";
import { REMINDER_KINDS } from "@/lib/enums";

const dto = {
  id: "r1",
  kind: "FollowUp",
  dueAt: "2026-12-24T23:30:00Z",
  applicationId: "a1",
  subjectAt: null,
  subjectDate: null,
  dismissed: false,
};

describe("toReminder", () => {
  it("names the application, and stands without the name", () => {
    const subject = { role: "Engineer", companyName: null };

    expect(toReminder(dto, new Map([["a1", subject]])).subject).toEqual(subject);
    expect(toReminder(dto, new Map()).subject).toBeNull();
  });
});

describe("describeReminder", () => {
  it("dates an interview in the account's zone", () => {
    const reminder = toReminder(
      { ...dto, kind: "InterviewHourBefore", subjectAt: "2026-12-25T23:30:00Z" },
      new Map(),
    );

    expect(describeReminder(reminder, "Europe/Belgrade")).toBe("Interview on 26 Dec 2026, 00:30");
  });

  it("dates a deadline as the day it is, whatever the zone", () => {
    const reminder = toReminder(
      { ...dto, kind: "OfferDecisionDayBefore", subjectDate: "2026-12-26" },
      new Map(),
    );

    expect(describeReminder(reminder, "Pacific/Honolulu")).toBe(
      "Offer decision due on 26 Dec 2026",
    );
  });

  it("has words for every kind, and for one it has never heard of", () => {
    for (const kind of REMINDER_KINDS) {
      expect(describeReminder(toReminder({ ...dto, kind }, new Map()), null)).not.toBe("Reminder");
    }

    expect(describeReminder(toReminder({ ...dto, kind: "New" }, new Map()), null)).toBe("Reminder");
  });
});

describe("groupByDay", () => {
  it("splits on the account's midnight rather than on UTC's", () => {
    const reminders = ["2026-12-25T10:00:00Z", "2026-12-24T23:30:00Z", "2026-12-24T10:00:00Z"].map(
      (dueAt, index) => toReminder({ ...dto, id: String(index), dueAt }, new Map()),
    );
    const shape = (zone: string) =>
      groupByDay(reminders, zone).map(({ day, reminders: held }) => [day, held.length]);

    expect(shape("Etc/UTC")).toEqual([
      ["2026-12-25", 1],
      ["2026-12-24", 2],
    ]);
    expect(shape("Europe/Belgrade")).toEqual([
      ["2026-12-25", 2],
      ["2026-12-24", 1],
    ]);
  });
});

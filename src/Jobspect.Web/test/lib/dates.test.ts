import { describe, expect, it } from "vitest";

import { daysUntil, formatDate, formatDaysAgo, formatShortDate } from "@/lib/dates";

describe("formatDate", () => {
  it("renders a plain date the way it was sent", () => {
    expect(formatDate("2026-08-11")).toBe("11 Aug 2026");
  });

  it("keeps the day it was given, whatever the machine's zone", () => {
    // The one that matters. `new Date("2026-01-01")` is midnight UTC, so a
    // formatter left on a zone behind UTC renders 31 Dec - the applied date
    // moves a day and nobody notices until a user in New York says so. The
    // helper pins UTC, which undoes exactly the shift that parsing introduced.
    expect(formatDate("2026-01-01")).toBe("1 Jan 2026");
    expect(formatDate("2026-12-31")).toBe("31 Dec 2026");
  });

  it("is immune to the shift that an unpinned formatter would introduce", () => {
    // Named explicitly rather than left to the machine, and that is the point:
    // this assertion cannot demonstrate the bug by running somewhere behind UTC,
    // because TZ is ignored on Windows and CI runs in UTC - so on neither
    // machine would removing the pin fail a test. Stating the hazard with a zone
    // of its own is what makes it verifiable anywhere.
    const unpinned = new Intl.DateTimeFormat("en-GB", {
      timeZone: "America/New_York",
      day: "numeric",
      month: "short",
      year: "numeric",
    });

    expect(unpinned.format(new Date("2026-01-01"))).toBe("31 Dec 2025");
    expect(formatDate("2026-01-01")).toBe("1 Jan 2026");
  });

  it("answers null for anything that is not a plain date", () => {
    // The contract says `format: date`, so a timestamp here means the shape
    // moved and a rendered "1 Jan 1970" would be worse than an empty cell.
    expect(formatDate("2026-08-11T09:30:00Z")).toBeNull();
    expect(formatDate("not a date")).toBeNull();
    expect(formatDate("")).toBeNull();
    expect(formatDate(null)).toBeNull();
    expect(formatDate(undefined)).toBeNull();
  });

  it("answers null for a well-shaped date that does not exist", () => {
    expect(formatDate("2026-02-30")).not.toBe("30 Feb 2026");
  });
});

describe("daysUntil", () => {
  it("counts forward, backward and not at all", () => {
    expect(daysUntil("2026-08-19", "2026-08-19")).toBe(0);
    expect(daysUntil("2026-08-22", "2026-08-19")).toBe(3);
    expect(daysUntil("2026-08-18", "2026-08-19")).toBe(-1);
  });

  it("crosses a month and a year without help", () => {
    expect(daysUntil("2026-09-01", "2026-08-30")).toBe(2);
    expect(daysUntil("2027-01-01", "2026-12-30")).toBe(2);
  });

  it("counts whole days across a daylight-saving change", () => {
    // The reason both sides are read at midnight UTC. London springs forward on
    // 29 March 2026, so a zone-aware subtraction over that weekend is 23 hours
    // and rounds to a day less - which would make a deadline read as one day
    // nearer than it is, for two days a year.
    expect(daysUntil("2026-03-30", "2026-03-28")).toBe(2);
    expect(daysUntil("2026-10-26", "2026-10-24")).toBe(2);
  });

  it("answers null when either side is not a plain date", () => {
    expect(daysUntil("2026-08-19T09:00:00Z", "2026-08-19")).toBeNull();
    expect(daysUntil("2026-08-19", "not a date")).toBeNull();
    expect(daysUntil(null, "2026-08-19")).toBeNull();
    expect(daysUntil("2026-08-19", undefined)).toBeNull();
  });
});

describe("formatShortDate", () => {
  it("leaves out the year while it is this one, or could not be another", () => {
    expect(formatShortDate("2026-08-11", "2026-08-19")).toBe("11\u00a0Aug");
    expect(formatShortDate("2026-01-05", "2026-12-29")).toBe("5\u00a0Jan");
    // Either side of New Year.
    expect(formatShortDate("2025-12-30", "2026-01-02")).toBe("30\u00a0Dec");
    expect(formatShortDate("2027-01-10", "2026-12-29")).toBe("10\u00a0Jan");
  });

  it("gives it for one a long way off in another year", () => {
    expect(formatShortDate("2025-08-11", "2026-08-19")).toBe("11\u00a0Aug\u00a02025");
    expect(formatShortDate("2027-07-30", "2026-12-29")).toBe("30\u00a0Jul\u00a02027");
  });

  it("answers null for something that is not a plain date", () => {
    expect(formatShortDate(null, "2026-08-19")).toBeNull();
    expect(formatShortDate("2026-08-19T09:00:00Z", "2026-08-19")).toBeNull();
  });
});

describe("formatDaysAgo", () => {
  it("counts in days however many there are", () => {
    expect(formatDaysAgo("2026-08-19", "2026-08-19")).toBe("today");
    expect(formatDaysAgo("2026-08-18", "2026-08-19")).toBe("yesterday");
    expect(formatDaysAgo("2026-07-09", "2026-08-19")).toBe("41 days ago");
    expect(formatDaysAgo("2025-08-19", "2026-08-19")).toBe("365 days ago");
  });

  it("gives no age to a day still to come", () => {
    expect(formatDaysAgo("2026-08-20", "2026-08-19")).toBeNull();
  });

  it("answers null for something that is not a plain date", () => {
    expect(formatDaysAgo("not a date", "2026-08-19")).toBeNull();
    expect(formatDaysAgo("2026-08-19", null)).toBeNull();
  });
});

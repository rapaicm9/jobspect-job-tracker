import { describe, expect, it } from "vitest";

import { toClosingNote, toDecisionNote } from "@/lib/date-notes";

const TODAY = "2026-08-19";

describe("toClosingNote", () => {
  it("presses anything inside the reminder window", () => {
    // The window is three days because that is when the account's own reminder
    // fires, so the chip appears over exactly the days they are already being
    // told about rather than on a threshold this client invented.
    expect(toClosingNote("2026-08-19", TODAY)?.label).toBe("Closes today");
    expect(toClosingNote("2026-08-20", TODAY)?.label).toBe("Closes tomorrow");
    expect(toClosingNote("2026-08-21", TODAY)?.label).toBe("Closes in 2 days");
    expect(toClosingNote("2026-08-22", TODAY)).toEqual({
      date: "2026-08-22",
      label: "Closes in 3 days",
      pressing: true,
    });
  });

  it("says nothing about a date that is not near yet", () => {
    // A chip on every card is a chip that means nothing. Four days out is the
    // first day the account has heard nothing about.
    expect(toClosingNote("2026-08-23", TODAY)).toBeNull();
    expect(toClosingNote("2027-01-01", TODAY)).toBeNull();
  });

  it("states a date that has gone without pressing it", () => {
    // The application was sent before it closed, so nothing here is late.
    expect(toClosingNote("2026-08-18", TODAY)).toEqual({
      date: "2026-08-18",
      label: "Closed 18\u00a0Aug",
      pressing: false,
    });
    expect(toClosingNote("2025-08-30", TODAY)?.label).toBe("Closed 30\u00a0Aug\u00a02025");
  });

  it("answers null when there is no date or it cannot be read", () => {
    expect(toClosingNote(null, TODAY)).toBeNull();
    expect(toClosingNote("2026-08-20T09:00:00Z", TODAY)).toBeNull();
  });
});

describe("toDecisionNote", () => {
  it("is said however far off it is, and pressed once it is near", () => {
    expect(toDecisionNote("2026-08-19", TODAY)).toMatchObject({
      label: "Decide today",
      pressing: true,
    });
    expect(toDecisionNote("2026-08-20", TODAY)).toMatchObject({
      label: "Decide by tomorrow",
      pressing: true,
    });
    expect(toDecisionNote("2026-08-22", TODAY)).toMatchObject({
      label: "Decide by 22\u00a0Aug",
      pressing: true,
    });
    expect(toDecisionNote("2026-08-23", TODAY)).toMatchObject({
      label: "Decide by 23\u00a0Aug",
      pressing: false,
    });
    expect(toDecisionNote("2027-01-04", TODAY)?.label).toBe("Decide by 4\u00a0Jan");
  });

  it("says when it was once it has gone", () => {
    expect(toDecisionNote("2026-08-18", TODAY)).toMatchObject({
      label: "Was due 18\u00a0Aug",
      pressing: false,
    });
  });

  it("answers null when no date was recorded", () => {
    expect(toDecisionNote(null, TODAY)).toBeNull();
  });
});

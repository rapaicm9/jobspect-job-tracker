import { describe, expect, it } from "vitest";

import {
  campaignNamesInView,
  describeCard,
  factsFor,
  hasNothingActive,
  isBoardEmpty,
  toBoardCard,
  toClosingNote,
  toDecisionNote,
  type Board,
  type BoardCardSource,
} from "@/features/board/board";

const TODAY = "2026-08-19";

function aSource(overrides: Partial<BoardCardSource> = {}): BoardCardSource {
  return {
    id: "11111111-1111-4111-8111-111111111111",
    role: "Frontend Engineer",
    companyName: "Acme",
    appliedDate: "2026-08-01",
    applicationDeadline: null,
    offerDecisionDeadline: null,
    compensation: null,
    ...overrides,
  };
}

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
      label: "Closed 18 Aug",
      pressing: false,
    });
    expect(toClosingNote("2025-08-30", TODAY)?.label).toBe("Closed 30 Aug 2025");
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
      label: "Decide by 22 Aug",
      pressing: true,
    });
    expect(toDecisionNote("2026-08-23", TODAY)).toMatchObject({
      label: "Decide by 23 Aug",
      pressing: false,
    });
    expect(toDecisionNote("2027-01-04", TODAY)?.label).toBe("Decide by 4 Jan");
  });

  it("says when it was once it has gone", () => {
    expect(toDecisionNote("2026-08-18", TODAY)).toMatchObject({
      label: "Decision was due 18 Aug",
      pressing: false,
    });
  });

  it("answers null when no date was recorded", () => {
    expect(toDecisionNote(null, TODAY)).toBeNull();
  });
});

describe("toBoardCard", () => {
  it("says how long ago it was, and keeps the date", () => {
    // The age is what a reader compares cards by. The date is what the columns
    // are sorted by, and what the card says on hover.
    const card = toBoardCard(aSource(), TODAY);

    expect(card.applied).toBe("18 days ago");
    expect(card.appliedDate).toBe("2026-08-01");
  });

  it("gives the date itself for a day still to come", () => {
    // The API takes one, and "in 3 days" would be a promise rather than an age.
    expect(toBoardCard(aSource({ appliedDate: "2026-08-22" }), TODAY).applied).toBe("22 Aug");
  });

  it("carries an application with no company", () => {
    // Nothing about a company is required, and losing the card off the board
    // would be worse than a card with one line fewer.
    const card = toBoardCard(aSource({ companyName: null }), TODAY);

    expect(card.companyName).toBeNull();
    expect(card.role).toBe("Frontend Engineer");
  });

  it("holds no stage, because the column it sits in is the stage", () => {
    // The board asks for one stage per read, so a stage on the card would repeat
    // the request rather than state a fact about the row.
    expect(toBoardCard(aSource(), TODAY)).not.toHaveProperty("stage");
  });

  it("resolves its dates against the day it is handed, not the machine's", () => {
    const source = aSource({ applicationDeadline: "2026-08-20" });

    expect(toBoardCard(source, "2026-08-19").closing?.label).toBe("Closes tomorrow");
    // The same card, read by an account whose day has already turned over.
    expect(toBoardCard(source, "2026-08-21").closing?.label).toBe("Closed 20 Aug");
  });
});

describe("factsFor", () => {
  const card = toBoardCard(
    aSource({
      applicationDeadline: "2026-08-20",
      offerDecisionDeadline: "2026-08-21",
      compensation: { amount: 65000, currency: "GBP" },
    }),
    TODAY,
  );

  it("gives the posting's date only while nobody has answered", () => {
    expect(factsFor(card, "Applied")).toEqual({ note: card.closing, compensation: null });
    expect(factsFor(card, "Screening")).toEqual({ note: null, compensation: null });
    expect(factsFor(card, "Interview")).toEqual({ note: null, compensation: null });
  });

  it("gives the decision and the pay once there is an offer", () => {
    expect(factsFor(card, "Offer")).toEqual({ note: card.decision, compensation: "£65,000" });
  });
});

describe("campaignNamesInView", () => {
  const campaigns = [
    { id: "a", name: "Permanent" },
    { id: "b", name: "Contracting" },
    { id: "c", name: "Last year" },
  ];

  it("names the campaigns the cards are spread across", () => {
    expect([...campaignNamesInView(["a", "b", "a"], campaigns)]).toEqual([
      ["a", "Permanent"],
      ["b", "Contracting"],
    ]);
  });

  it("names none when every card is in the same one", () => {
    // However many the account holds: the name would be on every card and tell
    // none of them apart.
    expect(campaignNamesInView(["a", "a"], campaigns).size).toBe(0);
    expect(campaignNamesInView([], campaigns).size).toBe(0);
  });

  it("names none when the names could not be read", () => {
    expect(campaignNamesInView(["a", "b"], []).size).toBe(0);
  });
});

describe("isBoardEmpty", () => {
  const loaded = (cards: number) =>
    ({
      kind: "loaded",
      stage: "Applied",
      cards: Array.from({ length: cards }, (_, index) =>
        toBoardCard(aSource({ id: `${index}` }), TODAY),
      ),
      truncated: false,
    }) as const;

  it("is empty only when nothing is recorded at all", () => {
    const board: Board = {
      columns: [loaded(0)],
      closed: { kind: "counted", count: 0, atLeast: false },
    };

    expect(isBoardEmpty(board)).toBe(true);
  });

  it("is not empty when everything has been closed", () => {
    // The columns are all empty and the account is anything but new. Offering it
    // "record your first application" would be wrong about what happened.
    const board: Board = {
      columns: [loaded(0)],
      closed: { kind: "counted", count: 12, atLeast: false },
    };

    expect(isBoardEmpty(board)).toBe(false);
    expect(hasNothingActive(board.columns)).toBe(true);
  });

  it("is not empty when a column is simply holding something", () => {
    const board: Board = {
      columns: [loaded(1)],
      closed: { kind: "counted", count: 0, atLeast: false },
    };

    expect(isBoardEmpty(board)).toBe(false);
  });

  it("is not empty when a read failed", () => {
    // A column nobody could read is not a column known to be empty, and the empty
    // state would be claiming the account has nothing on the strength of an
    // outage.
    const board: Board = {
      columns: [loaded(0), { kind: "failed", stage: "Offer" }],
      closed: { kind: "counted", count: 0, atLeast: false },
    };

    expect(isBoardEmpty(board)).toBe(false);
    expect(hasNothingActive(board.columns)).toBe(false);
    expect(isBoardEmpty({ columns: [loaded(0)], closed: { kind: "failed" } })).toBe(false);
  });
});

describe("describeCard", () => {
  it("names the company when there is one", () => {
    expect(describeCard(toBoardCard(aSource(), TODAY))).toBe("Frontend Engineer at Acme");
    expect(describeCard(toBoardCard(aSource({ companyName: null }), TODAY))).toBe(
      "Frontend Engineer",
    );
  });
});

import { describe, expect, it } from "vitest";

import {
  describeCard,
  factsFor,
  hasNothingActive,
  isBoardEmpty,
  toBoardCard,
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
    expect(toBoardCard(aSource({ appliedDate: "2026-08-22" }), TODAY).applied).toBe("22\u00a0Aug");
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
    expect(toBoardCard(source, "2026-08-21").closing?.label).toBe("Closed 20\u00a0Aug");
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

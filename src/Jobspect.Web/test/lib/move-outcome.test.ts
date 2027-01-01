import { describe, expect, it } from "vitest";

import {
  isWorthRetrying,
  problemFor,
  successFor,
  undoneFor,
  type MoveOutcome,
} from "@/lib/move-outcome";

// Two gestures answer with this union now, so the sentences are held here rather
// than reached through a rendered board and a drag.

describe("successFor", () => {
  it("says a move along the pipeline as a move", () => {
    expect(successFor("Frontend Engineer at Acme", "Interview")).toBe(
      "Frontend Engineer at Acme moved to Interview.",
    );
  });

  it("says a close-out as a close-out", () => {
    // "Moved to Rejected" would send a listener looking for a column that is not
    // on this board. The card left it rather than moving along it.
    expect(successFor("Frontend Engineer", "Rejected")).toBe(
      "Frontend Engineer closed out as Rejected.",
    );
  });
});

describe("accepting", () => {
  it("is not said the way the other three are", () => {
    expect(successFor("Product Designer at Quillon", "Accepted")).toBe(
      "You accepted Product Designer at Quillon.",
    );
  });
});

describe("undoneFor", () => {
  it("says where the application is again", () => {
    expect(undoneFor("Frontend Engineer at Acme", "Interview", "Applied")).toBe(
      "Frontend Engineer at Acme is back in Applied.",
    );
  });

  it("says what a reopened application did not get back", () => {
    // Closing drops its reminders and reopening leaves them off, so an undo that
    // stopped at "is back" would be claiming nothing was lost.
    expect(undoneFor("Frontend Engineer", "Rejected", "Interview")).toMatch(
      /back in Interview\. Its reminders stay off/,
    );
  });
});

describe("problemFor", () => {
  const SUBJECT = "Frontend Engineer at Acme";
  const said = (result: MoveOutcome) => problemFor(result, SUBJECT, "Interview");

  const REFUSALS: Exclude<MoveOutcome, { kind: "moved" }>[] = [
    { kind: "illegal", detail: "An application cannot move from Offer to Applied." },
    { kind: "unavailable" },
    { kind: "in-flight" },
    { kind: "rate-limited", retryAfterSeconds: null },
    { kind: "rate-limited", retryAfterSeconds: 30 },
    { kind: "failed" },
  ];

  it("says nothing at all about a move that landed", () => {
    expect(said({ kind: "moved" })).toBeNull();
  });

  it("names the application in every one of them", () => {
    // The card is back in a column that may be off the screen, so a sentence about
    // "that move" leaves somebody guessing which.
    for (const refusal of REFUSALS) expect(said(refusal), refusal.kind).toContain(SUBJECT);
  });

  it("says closing out where that is what was refused", () => {
    expect(problemFor({ kind: "failed" }, SUBJECT, "Rejected")).toContain("was not closed out");
    expect(problemFor({ kind: "failed" }, SUBJECT, "Interview")).toContain("was not moved");
  });

  it("is about all of them when it was several that were refused", () => {
    expect(
      problemFor({ kind: "failed" }, "3 applications", "Ghosted", { isSeveral: true }),
    ).toMatch(/^3 applications were not closed out\./);
  });

  it("passes the pipeline's own refusal through verbatim", () => {
    // It names both stages, and it knows which move was refused better than a
    // client reconstructing the sentence would.
    const detail = "An application cannot move from Offer to Applied.";

    expect(said({ kind: "illegal", detail })).toContain(detail);
  });

  it("does not claim a move failed while it is still being written", () => {
    expect(said({ kind: "in-flight" })).toMatch(/still being saved/i);
    expect(said({ kind: "in-flight" })).not.toMatch(/was not/i);
  });

  it("says how long to wait when the API named a figure", () => {
    // The one refusal where "try again" is the wrong advice: trying again now is
    // what keeps the budget spent.
    expect(said({ kind: "rate-limited", retryAfterSeconds: 30 })).toContain("30 seconds");
    expect(said({ kind: "rate-limited", retryAfterSeconds: 1 })).toContain("in 1 second.");
  });

  it("does not invent a number when the API named none", () => {
    const message = said({ kind: "rate-limited", retryAfterSeconds: null });

    expect(message).toMatch(/wait a moment/i);
    expect(message).not.toMatch(/\d/);
  });

  it("offers another go only where one could end differently", () => {
    // The pipeline's refusal is final, and a spent budget is kept spent by asking.
    const kinds = REFUSALS.filter(isWorthRetrying).map((refusal) => refusal.kind);

    expect(kinds).toEqual(["unavailable", "in-flight", "failed"]);
  });
});

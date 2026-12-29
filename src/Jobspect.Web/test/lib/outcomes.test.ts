import { describe, expect, it } from "vitest";

import { TERMINAL_STAGES } from "@/lib/enums";
import { outcomeMeaning } from "@/lib/outcomes";

describe("outcomeMeaning", () => {
  it("says who said no", () => {
    // The question the names leave open. Turning an offer down is Withdrawn, and
    // Rejected is always theirs.
    expect(outcomeMeaning("Withdrawn", "Offer")).toBe("You turned it down");
    expect(outcomeMeaning("Withdrawn", "Interview")).toBe("You pulled out");
    expect(outcomeMeaning("Rejected", "Offer")).toBe("They said no");
  });

  it("means something different for each of them", () => {
    const meanings = TERMINAL_STAGES.map((outcome) => outcomeMeaning(outcome, "Offer"));

    expect(new Set(meanings).size).toBe(TERMINAL_STAGES.length);
  });
});

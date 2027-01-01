import { describe, expect, it } from "vitest";

import { closedOutAs, nameRows, putBack } from "@/features/applications/describe-moves";
import { toApplicationRow } from "@/features/applications/to-application-row";

const aRow = (role: string, companyName: string | null = "Acme", stage = "Applied") =>
  toApplicationRow({
    id: role,
    campaignId: "campaign",
    role,
    companyName,
    stage,
    pipelineStage: stage,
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
  });

const [one, two, three] = [aRow("Analyst"), aRow("Designer"), aRow("Engineer", null)];
const NONE = { moved: [], already: [], gone: [] };

it("names one and counts more", () => {
  expect(nameRows([one])).toBe("Analyst at Acme");
  expect(nameRows([one, two])).toBe("2 applications");
});

describe("closing out", () => {
  it.each([
    [{ ...NONE, moved: [one] }, "Analyst at Acme closed out as Ghosted."],
    [{ ...NONE, moved: [one, two, three] }, "3 applications closed out as Ghosted."],
    [
      { ...NONE, moved: [one, two], gone: [three] },
      "2 applications closed out as Ghosted. Engineer was not: it no longer exists.",
    ],
    [
      { ...NONE, moved: [one], gone: [two, three] },
      "Analyst at Acme closed out as Ghosted. 2 others were not: they no longer exist.",
    ],
    [
      { ...NONE, moved: [one], already: [two] },
      "Analyst at Acme closed out as Ghosted. Designer at Acme was already Ghosted.",
    ],
    [{ ...NONE, already: [one, two] }, "2 applications were already Ghosted."],
    [{ ...NONE, gone: [one] }, "Analyst at Acme was not closed out: it no longer exists."],
    [{ ...NONE, gone: [one, two] }, "2 applications were not closed out: they no longer exist."],
  ])("says what became of each of them", (answer, said) => {
    expect(closedOutAs(answer, "Ghosted")).toBe(said);
  });
});

describe("putting them back", () => {
  it.each([
    [
      { back: [one, two, three], gone: [] },
      "3 applications are back where they were. Their reminders stay off until you change one of their dates.",
    ],
    [
      { back: [aRow("Analyst", "Acme", "Interview")], gone: [] },
      "Analyst at Acme is back in Interview. Its reminders stay off until you change one of its dates.",
    ],
    [{ back: [], gone: [one] }, "Analyst at Acme was not put back: it no longer exists."],
  ])("says where they are, and what they did not get back", (answer, said) => {
    expect(putBack(answer, "Rejected")).toBe(said);
  });
});

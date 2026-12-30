import { describe, expect, it } from "vitest";

import { campaignNamesInView } from "@/features/campaigns/names-in-view";

describe("campaignNamesInView", () => {
  const campaigns = [
    { id: "a", name: "Permanent" },
    { id: "b", name: "Contracting" },
    { id: "c", name: "Last year" },
  ];

  it("names the campaigns the applications are spread across", () => {
    expect([...campaignNamesInView(["a", "b", "a"], campaigns)]).toEqual([
      ["a", "Permanent"],
      ["b", "Contracting"],
    ]);
  });

  it("names none when they are all in the same one", () => {
    // However many the account holds: the name would be on all of them and tell
    // none of them apart.
    expect(campaignNamesInView(["a", "a"], campaigns).size).toBe(0);
    expect(campaignNamesInView([], campaigns).size).toBe(0);
  });

  it("names none when the names could not be read", () => {
    expect(campaignNamesInView(["a", "b"], []).size).toBe(0);
  });
});

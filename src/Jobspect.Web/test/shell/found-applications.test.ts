import { describe, expect, it } from "vitest";

import {
  describeFound,
  stillMatching,
  type FoundApplication,
} from "@/features/shell/found-applications";

const found: FoundApplication[] = [
  { id: "a", role: "Learning Designer", companyName: "Pinepoint", stage: "Applied" },
  { id: "b", role: "Product Designer", companyName: "Quillon", stage: "Rejected" },
  { id: "c", role: "UX Researcher", companyName: null, stage: "Offer" },
];

const ids = (query: string) => stillMatching(found, query).map(({ id }) => id);

describe("stillMatching", () => {
  it("wants every word, in the role or the company", () => {
    // The API's rule. Looser here and a row would stay that the next answer drops.
    expect(ids("designer")).toEqual(["a", "b"]);
    expect(ids("QUILLON design")).toEqual(["b"]);
    expect(ids("designer pine")).toEqual(["a"]);
    expect(ids("researcher quillon")).toEqual([]);
  });

  it("takes nothing out for a word not yet begun", () => {
    expect(ids("designer ")).toEqual(["a", "b"]);
  });
});

describe("describeFound", () => {
  it("names the company when there is one", () => {
    expect(found.map(describeFound)).toEqual([
      "Learning Designer at Pinepoint",
      "Product Designer at Quillon",
      "UX Researcher",
    ]);
  });
});

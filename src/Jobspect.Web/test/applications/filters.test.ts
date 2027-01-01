import { createLoader } from "nuqs/server";
import { describe, expect, it } from "vitest";

import {
  applicationsQueryKey,
  asShown,
  DEFAULT_FILTERS,
  filterParsers,
  isNarrowed,
  outcomesOf,
  showOf,
  toggled,
  toSearch,
  withoutCustomFields,
} from "@/features/applications/filters";
import { ACTIVE_STAGES, TERMINAL_STAGES } from "@/lib/enums";

// The parsers are exercised through a loader rather than called by hand, so what
// is asserted is what a URL actually produces.
const load = createLoader(filterParsers);

describe("the filter parsers", () => {
  it("defaults an empty query string to what is due next, first", () => {
    expect(load("")).toEqual(DEFAULT_FILTERS);
    expect(DEFAULT_FILTERS).toMatchObject({ sortBy: "nextDate", sortDirection: "asc" });
  });

  it("reads a stage filter and a sort out of the URL", () => {
    expect(
      load("?stage=Applied,Offer&lane=Offer&query=acme&sortBy=appliedDate&sortDirection=desc"),
    ).toEqual({
      stage: ["Applied", "Offer"],
      lane: ["Offer"],
      query: "acme",
      sortBy: "appliedDate",
      sortDirection: "desc",
      customFieldId: null,
      customFieldValue: null,
      sortCustomFieldId: null,
      // Absent from the URL, and absent means the account's default campaign.
      campaignId: null,
    });
  });

  it("falls back on a sort key it does not offer", () => {
    // The URL is user input. Sorting by role is a thing somebody could type and
    // the endpoint does not do - a list in the default order is the answer, not
    // a 422.
    expect(load("?sortBy=role").sortBy).toBe(DEFAULT_FILTERS.sortBy);
    // One it used to offer, and what is due next answers better.
    expect(load("?sortBy=applicationDeadline").sortBy).toBe(DEFAULT_FILTERS.sortBy);
    expect(load("?sortDirection=sideways").sortDirection).toBe(DEFAULT_FILTERS.sortDirection);
  });

  it("keeps an unknown stage rather than dropping it here", () => {
    // Narrowing happens server-side, where the stage union can be imported. This
    // parser runs on both sides and cannot reach it.
    expect(load("?stage=Onboarding").stage).toEqual(["Onboarding"]);
  });
});

describe("applicationsQueryKey", () => {
  it("separates two filter sets that differ only by sort", () => {
    // Sharing a key would hand the second walk the first one's cursor, which the
    // API answers with a sort mismatch. ADR 0008 invalidates a cursor in flight
    // when the order changes, so a new walk per filter set is required.
    expect(applicationsQueryKey({ ...DEFAULT_FILTERS, sortDirection: "desc" })).not.toEqual(
      applicationsQueryKey(DEFAULT_FILTERS),
    );
  });

  it("separates two stage selections", () => {
    expect(applicationsQueryKey({ ...DEFAULT_FILTERS, stage: ["Applied"] })).not.toEqual(
      applicationsQueryKey({ ...DEFAULT_FILTERS, stage: ["Offer"] }),
    );
  });

  it.each([
    { customFieldId: "f", customFieldValue: "a" },
    { customFieldId: "f", customFieldValue: "b" },
    { sortCustomFieldId: "f" },
    { lane: ["Offer"] },
    { query: "acme" },
  ])("separates a walk narrowed or ordered another way: %o", (change) => {
    expect(applicationsQueryKey({ ...DEFAULT_FILTERS, ...change })).not.toEqual(
      applicationsQueryKey(DEFAULT_FILTERS),
    );
  });

  it("treats the same stages in a different order as one walk", () => {
    // The API answers both identically, so two cache entries would only fetch
    // the same rows twice.
    expect(applicationsQueryKey({ ...DEFAULT_FILTERS, stage: ["Offer", "Applied"] })).toEqual(
      applicationsQueryKey({ ...DEFAULT_FILTERS, stage: ["Applied", "Offer"] }),
    );
  });

  it("treats a search with a space after it as the same search", () => {
    // Halfway through typing the next word. The same request, so the same walk.
    expect(applicationsQueryKey({ ...DEFAULT_FILTERS, query: "acme " })).toEqual(
      applicationsQueryKey({ ...DEFAULT_FILTERS, query: "acme" }),
    );
  });
});

describe("asShown", () => {
  it("says some of the active stages as the open ones in those lanes", () => {
    // What every link to this list used to say, and what the headings can show.
    expect(asShown({ ...DEFAULT_FILTERS, stage: ["Offer"] })).toEqual({
      ...DEFAULT_FILTERS,
      stage: [...ACTIVE_STAGES],
      lane: ["Offer"],
    });
  });

  it.each([
    { stage: [] },
    { stage: [...ACTIVE_STAGES] },
    { stage: [...ACTIVE_STAGES], lane: ["Offer"] },
    { stage: ["Rejected"], lane: ["Offer"] },
    { stage: ["Offer", "Rejected"] },
  ])("leaves what the controls can already say: %o", (change) => {
    const filters = { ...DEFAULT_FILTERS, ...change };

    expect(asShown(filters)).toEqual(filters);
  });
});

describe("showOf and outcomesOf", () => {
  it.each([
    { stage: [], show: "all", outcomes: [] },
    { stage: [...ACTIVE_STAGES], show: "active", outcomes: [] },
    { stage: [...TERMINAL_STAGES], show: "closed", outcomes: [] },
    // Some of the closed ones are still the closed ones, with the outcomes named.
    { stage: ["Ghosted", "Rejected"], show: "closed", outcomes: ["Rejected", "Ghosted"] },
    // Only a link can ask for this, and no one button says it.
    { stage: ["Offer", "Rejected"], show: null, outcomes: [] },
  ])("reads $stage as $show", ({ stage, show, outcomes }) => {
    const filters = { ...DEFAULT_FILTERS, stage };

    expect(showOf(filters)).toBe(show);
    expect(outcomesOf(filters)).toEqual(outcomes);
  });
});

describe("toggled", () => {
  it("adds what is not there and takes out what is", () => {
    expect(toggled(["Offer"], "Applied")).toEqual(["Offer", "Applied"]);
    expect(toggled(["Offer", "Applied"], "Offer")).toEqual(["Applied"]);
  });
});

describe("withoutCustomFields", () => {
  it("drops the paid half and keeps the rest", () => {
    const asked = load(
      "?stage=Offer&campaignId=c&customFieldId=f&customFieldValue=a&sortCustomFieldId=f",
    );

    expect(withoutCustomFields(asked)).toEqual({
      ...DEFAULT_FILTERS,
      stage: ["Offer"],
      campaignId: "c",
    });
  });
});

describe("isNarrowed", () => {
  it("counts every kind of filter, and not a sort", () => {
    expect(isNarrowed({ ...DEFAULT_FILTERS, stage: ["Offer"] })).toBe(true);
    expect(isNarrowed({ ...DEFAULT_FILTERS, lane: ["Offer"] })).toBe(true);
    expect(isNarrowed({ ...DEFAULT_FILTERS, query: "acme" })).toBe(true);
    expect(isNarrowed({ ...DEFAULT_FILTERS, query: " " })).toBe(false);
    expect(isNarrowed({ ...DEFAULT_FILTERS, customFieldId: "f" })).toBe(true);
    expect(isNarrowed({ ...DEFAULT_FILTERS, sortCustomFieldId: "f" })).toBe(false);
  });
});

describe("toSearch", () => {
  it("says the same filters the same way, whichever was set first, and no defaults", () => {
    const filters = { ...DEFAULT_FILTERS, query: "figma", lane: ["Interview"], campaignId: "c1" };

    expect(toSearch(filters)).toBe("lane=Interview&query=figma&campaignId=c1");
    const backwards = Object.fromEntries(Object.entries(filters).reverse()) as typeof filters;
    expect(toSearch(backwards)).toBe(toSearch(filters));
    expect(toSearch(DEFAULT_FILTERS)).toBe("");
  });
});

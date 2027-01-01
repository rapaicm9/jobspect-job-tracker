import { describe, expect, it } from "vitest";

import type { CustomFieldDefinition } from "@/features/applications/custom-field-answers";
import { filterNames, nothingFound } from "@/features/applications/describe-filters";
import { DEFAULT_FILTERS, type ApplicationFilters } from "@/features/applications/filters";
import { ACTIVE_STAGES, TERMINAL_STAGES } from "@/lib/enums";

function aField(overrides: Partial<CustomFieldDefinition>): CustomFieldDefinition {
  return { id: "team", label: "Team", type: "Text", options: [], isArchived: false, ...overrides };
}

const FIELDS = [aField({}), aField({ id: "remote", label: "Remote OK", type: "Checkbox" })];

function asking(overrides: Partial<ApplicationFilters>): ApplicationFilters {
  return { ...DEFAULT_FILTERS, ...overrides };
}

describe("filterNames", () => {
  it("names each filter by its control, and the lanes in their own order", () => {
    expect(
      filterNames(asking({ stage: [...TERMINAL_STAGES], lane: ["Offer", "Applied"] }), []),
    ).toEqual(["Closed", "Applied", "Offer"]);
    expect(filterNames(asking({ stage: [...ACTIVE_STAGES] }), [])).toEqual(["Active"]);
  });

  it("names the outcomes and not the closed ones they were picked from", () => {
    expect(filterNames(asking({ stage: ["Ghosted", "Rejected"] }), [])).toEqual([
      "Rejected",
      "Ghosted",
    ]);
  });

  it("says which field, and its answer as the form words it", () => {
    const names = (customFieldId: string, customFieldValue: string) =>
      filterNames(asking({ customFieldId, customFieldValue }), FIELDS);

    expect(names("team", "Platform")).toEqual(["Team: Platform"]);
    expect(names("remote", "true")).toEqual(["Remote OK: Yes"]);
    // Still narrowing the list when its definition could not be read.
    expect(names("gone", "x")).toEqual(["One of your fields"]);
  });

  it("has nothing to say about the whole list, or about a search", () => {
    expect(filterNames(asking({ query: "figma" }), FIELDS)).toEqual([]);
  });
});

describe("nothingFound", () => {
  it("quotes the words, names the filters, or does both", () => {
    expect(nothingFound(asking({ query: " zzzz " }), [])).toBe("Nothing matches “zzzz”.");
    expect(nothingFound(asking({ stage: [...TERMINAL_STAGES], lane: ["Interview"] }), [])).toBe(
      "No applications match Closed and Interview.",
    );
    expect(
      nothingFound(
        asking({
          query: "zzzz",
          lane: ["Offer"],
          customFieldId: "team",
          customFieldValue: "Platform",
        }),
        FIELDS,
      ),
    ).toBe("Nothing matches “zzzz” in Offer and Team: Platform.");
  });
});

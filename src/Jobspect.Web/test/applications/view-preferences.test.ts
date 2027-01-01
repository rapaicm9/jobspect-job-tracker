import { describe, expect, it } from "vitest";

import {
  DEFAULT_VIEW_PREFERENCES,
  fieldsToShow,
  parseViewPreferences,
  serialiseViewPreferences,
} from "@/features/applications/view-preferences";

const TEAM = "11111111-1111-4111-8111-111111111111";
const STACK = "33333333-3333-4333-8333-333333333333";

describe("parseViewPreferences", () => {
  it("reads back what it wrote", () => {
    const preferences = {
      density: "compact",
      shown: ["location"],
      fields: [TEAM, STACK],
      lanesExplained: true,
    } as const;

    expect(parseViewPreferences(serialiseViewPreferences(preferences))).toEqual(preferences);
  });

  it("defaults when there is no cookie", () => {
    expect(parseViewPreferences(null)).toEqual(DEFAULT_VIEW_PREFERENCES);
    expect(parseViewPreferences(undefined)).toEqual(DEFAULT_VIEW_PREFERENCES);
    expect(parseViewPreferences("")).toEqual(DEFAULT_VIEW_PREFERENCES);
  });

  it("shows no details until somebody asks for them", () => {
    expect(DEFAULT_VIEW_PREFERENCES.shown).toEqual([]);
    // What this cookie held when it said which columns to hide.
    expect(parseViewPreferences("density=compact&hidden=location").shown).toEqual([]);
  });

  it("falls back on a density it does not recognise", () => {
    // The user can edit this cookie, so the value is input. "tiny" has to render
    // a list at the default height rather than a row of nothing.
    expect(parseViewPreferences("density=tiny").density).toBe(DEFAULT_VIEW_PREFERENCES.density);
  });

  it("drops a detail it does not recognise and keeps the rest, in the order they are said", () => {
    expect(parseViewPreferences("density=compact&shown=source,salary,location").shown).toEqual([
      "location",
      "source",
    ]);
  });

  it("drops a field that is not an id, and any past as many as there can be", () => {
    // It goes into a request, and the cookie is the user's to write.
    expect(parseViewPreferences(`fields=${TEAM},salary,,../x,${STACK}`).fields).toEqual([
      TEAM,
      STACK,
    ]);
    expect(parseViewPreferences(`fields=${Array(80).fill(TEAM).join(",")}`).fields).toHaveLength(
      50,
    );
  });

  it("survives junk", () => {
    expect(parseViewPreferences("%%%")).toEqual(DEFAULT_VIEW_PREFERENCES);
  });
});

describe("fieldsToShow", () => {
  const preferences = { ...DEFAULT_VIEW_PREFERENCES, fields: [TEAM] };

  it("adds the one the list is sorted by, which would otherwise look like no order", () => {
    expect(fieldsToShow(preferences, null)).toEqual([TEAM]);
    expect(fieldsToShow(preferences, STACK)).toEqual([TEAM, STACK]);
    expect(fieldsToShow(preferences, TEAM)).toEqual([TEAM]);
  });
});

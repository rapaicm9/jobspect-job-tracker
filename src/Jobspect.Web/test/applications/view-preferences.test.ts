import { describe, expect, it } from "vitest";

import {
  DEFAULT_VIEW_PREFERENCES,
  parseViewPreferences,
  serialiseViewPreferences,
} from "@/features/applications/view-preferences";

describe("parseViewPreferences", () => {
  it("reads back what it wrote", () => {
    const written = serialiseViewPreferences({ density: "compact", shown: ["location"] });

    expect(parseViewPreferences(written)).toEqual({ density: "compact", shown: ["location"] });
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
    expect(parseViewPreferences("density=compact&shown=source,salary,location")).toEqual({
      density: "compact",
      shown: ["location", "source"],
    });
  });

  it("survives junk", () => {
    expect(parseViewPreferences("%%%")).toEqual(DEFAULT_VIEW_PREFERENCES);
  });
});

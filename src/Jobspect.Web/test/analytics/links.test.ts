import { createLoader } from "nuqs/server";
import { describe, expect, it } from "vitest";

import { endedHref, openHref } from "@/features/analytics/links";
import { STOPS } from "@/features/analytics/progress";
import { filterParsers } from "@/features/applications/filters";
import { ACTIVE_STAGES, TERMINAL_STAGES } from "@/lib/enums";

// Loaded back through the list's own parsers, as the board's links are: a link
// that only looks right opens an unfiltered list, and nothing says so.
const load = createLoader(filterParsers);

function filtersOf(href: string) {
  return load(href.slice(href.indexOf("?")));
}

describe("the way from a figure to its applications", () => {
  it("opens the ones still at a stage, without the closed ones in that lane", () => {
    expect(filtersOf(openHref(null, "Screening"))).toMatchObject({
      stage: [...ACTIVE_STAGES],
      lane: ["Screening"],
      campaignId: null,
    });
  });

  it("opens the ones that stopped at a stage, by where they were closed from", () => {
    expect(filtersOf(endedHref(null, STOPS, "Interview"))).toMatchObject({
      stage: ["Rejected", "Ghosted"],
      lane: ["Interview"],
    });
  });

  it("opens every open one and every closed one", () => {
    expect(filtersOf(openHref(null))).toMatchObject({ stage: [...ACTIVE_STAGES], lane: [] });
    expect(filtersOf(endedHref(null))).toMatchObject({ stage: [...TERMINAL_STAGES], lane: [] });
  });

  it("stays in the campaign the figure was counted in", () => {
    expect(filtersOf(openHref("abc-123", "Applied")).campaignId).toBe("abc-123");
    expect(filtersOf(endedHref("abc-123", ["Ghosted"], "Applied"))).toMatchObject({
      stage: ["Ghosted"],
      lane: ["Applied"],
      campaignId: "abc-123",
    });
  });
});

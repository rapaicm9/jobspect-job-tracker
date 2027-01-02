import { describe, expect, it } from "vitest";

import { SHOWN_SLICES } from "@/features/analytics/breakdown";
import {
  CHARTED_MONTHS,
  isChartable,
  NOT_ANSWERED,
  toCustomFieldChart,
  type CustomFieldChartResponse,
} from "@/features/analytics/custom-field-chart";

function response(overrides: Partial<CustomFieldChartResponse>): CustomFieldChartResponse {
  return {
    label: "Field",
    type: "SingleSelect",
    applications: 4,
    categories: null,
    numbers: null,
    periods: null,
    ...overrides,
  };
}

describe("a custom-field chart", () => {
  it("keeps the applications that did not answer", () => {
    const chart = toCustomFieldChart(
      response({
        categories: [
          { value: "Yes", count: 1 },
          { value: null, count: 3 },
        ],
      }),
    );

    expect(chart).toMatchObject({
      kind: "select",
      multiple: false,
      buckets: [
        { label: "Yes", answered: true },
        { label: NOT_ANSWERED, count: 3, answered: false },
      ],
    });
  });

  it("knows a field whose counts can exceed the applications", () => {
    expect(toCustomFieldChart(response({ type: "MultiSelect", categories: [] }))).toMatchObject({
      kind: "select",
      multiple: true,
    });
  });

  it("draws only as many options as there is room for, and keeps the rest", () => {
    const categories = Array.from({ length: 12 }, (_, index) => ({
      value: `Option ${String(index)}`,
      count: 12 - index,
    }));
    const chart = toCustomFieldChart(
      response({ categories: [...categories, { value: null, count: 1 }] }),
    );

    // The ones without an answer are counted beside the chart, where they cannot be the
    // longest bar in it.
    expect(chart.kind === "select" && chart.shown).toHaveLength(SHOWN_SLICES);
    expect(chart.kind === "select" && chart.shown.every(({ answered }) => answered)).toBe(true);
    expect(chart.kind === "select" && chart.buckets.at(-1)?.label).toBe(NOT_ANSWERED);
    expect(chart.kind === "select" && chart.buckets).toHaveLength(13);
  });

  it("has no figures for a number nobody answered", () => {
    expect(toCustomFieldChart(response({ type: "Number" }))).toMatchObject({
      kind: "number",
      figures: null,
    });
  });

  it("fills the months between two known ones, across a year", () => {
    const chart = toCustomFieldChart(
      response({
        type: "Date",
        periods: [
          { periodStart: "2026-11-01", count: 2 },
          { periodStart: "2027-01-01", count: 1 },
        ],
      }),
    );

    expect(chart).toMatchObject({
      months: [
        { periodStart: "2026-11-01", count: 2 },
        { periodStart: "2026-12-01", count: 0 },
        { periodStart: "2027-01-01", count: 1 },
      ],
      earlier: [],
    });
  });

  it("bounds the axis when one date is far from the rest", () => {
    const chart = toCustomFieldChart(
      response({
        type: "Date",
        periods: [
          { periodStart: "1026-01-01", count: 1 },
          { periodStart: "2026-01-01", count: 1 },
        ],
      }),
    );

    expect(chart.kind === "date" && chart.months.length).toBe(CHARTED_MONTHS);
    expect(chart.kind === "date" && chart.earlier).toHaveLength(1);
  });

  it("does not guess when the payload disagrees with the type, or the type is new", () => {
    expect(toCustomFieldChart(response({ categories: null })).kind).toBe("unreadable");
    expect(toCustomFieldChart(response({ type: "Date" })).kind).toBe("unreadable");
    expect(toCustomFieldChart(response({ type: "Rating", categories: [] })).kind).toBe(
      "unreadable",
    );
  });

  it("is offered for the types the API charts and no others", () => {
    expect((["SingleSelect", "MultiSelect", "Number", "Date"] as const).every(isChartable)).toBe(
      true,
    );
    expect(isChartable("Text")).toBe(false);
    expect(isChartable("Url")).toBe(false);
    expect(isChartable("Checkbox")).toBe(false);
    expect(isChartable(null)).toBe(false);
  });
});

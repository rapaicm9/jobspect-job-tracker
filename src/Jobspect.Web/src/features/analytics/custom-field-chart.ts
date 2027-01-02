import { toCustomFieldType, type CustomFieldType } from "@/lib/enums";

import { SHOWN_SLICES } from "./breakdown";

export const NOT_ANSWERED = "Not answered";

/** Two years. A date field can hold any date, so the axis needs a bound. */
export const CHARTED_MONTHS = 24;

/** The types the API draws a chart for. Text and links are never offered. */
export const CHARTABLE_TYPES = ["SingleSelect", "MultiSelect", "Number", "Date"] as const;

export function isChartable(type: CustomFieldType | null): boolean {
  return type !== null && (CHARTABLE_TYPES as readonly string[]).includes(type);
}

export interface NumberFigures {
  answered: number;
  minimum: number;
  lowerQuartile: number;
  median: number;
  upperQuartile: number;
  maximum: number;
}

export interface MonthCount {
  /** The first of the month. */
  periodStart: string;
  count: number;
}

export interface Bucket {
  label: string;
  count: number;
  answered: boolean;
}

export type CustomFieldChart = { label: string; applications: number } &
  /**
   * `shown` is what a chart has room for, and `buckets` is every option chosen and the
   * ones without an answer. Those are often most of them, and would be the longest bar.
   */
  (
    | {
        kind: "select";
        multiple: boolean;
        answered: number;
        buckets: Bucket[];
        shown: Bucket[];
      }
    /** Null when nobody answered: there is nothing to summarise. */
    | { kind: "number"; figures: NumberFigures | null }
    /** `earlier` is newest first, and only the months something was recorded in. */
    | { kind: "date"; answered: number; months: MonthCount[]; earlier: MonthCount[] }
    /** A type this build does not know, or a payload that disagrees with its type. */
    | { kind: "unreadable" }
  );

/** The response fields this reads. Structural, so the DTO satisfies it. */
export interface CustomFieldChartResponse {
  label: string;
  type: string;
  applications: number;
  categories: { value: string | null; count: number }[] | null;
  numbers: NumberFigures | null;
  periods: MonthCount[] | null;
}

function monthIndex(date: string): number | null {
  const parsed = /^(\d{4})-(\d{2})-\d{2}$/.exec(date);
  return parsed === null ? null : Number(parsed[1]) * 12 + Number(parsed[2]) - 1;
}

function monthStart(index: number): string {
  const year = String(Math.floor(index / 12)).padStart(4, "0");
  return `${year}-${String((index % 12) + 1).padStart(2, "0")}-01`;
}

/** Fills the gaps between known months, for the latest stretch only. */
function fillMonths(periods: MonthCount[]) {
  const recorded = periods
    .filter((period) => monthIndex(period.periodStart) !== null)
    .toSorted((a, b) => a.periodStart.localeCompare(b.periodStart));

  const first = monthIndex(recorded[0]?.periodStart ?? "");
  const last = monthIndex(recorded.at(-1)?.periodStart ?? "");
  if (first === null || last === null) return { answered: 0, months: [], earlier: [] };

  const counts = new Map(recorded.map((period) => [period.periodStart, period.count]));
  const from = Math.max(first, last - CHARTED_MONTHS + 1);

  const months = Array.from({ length: last - from + 1 }, (_, offset) => {
    const periodStart = monthStart(from + offset);
    const count = counts.get(periodStart);
    return { periodStart, count: count === undefined ? 0 : count };
  });

  return {
    answered: recorded.reduce((sum, { count }) => sum + count, 0),
    months,
    earlier: recorded.filter((period) => period.periodStart < monthStart(from)).toReversed(),
  };
}

export function toCustomFieldChart(response: CustomFieldChartResponse): CustomFieldChart {
  const { label, applications, categories, numbers, periods } = response;
  const base = { label, applications };
  const type = toCustomFieldType(response.type);

  switch (type) {
    case "SingleSelect":
    case "MultiSelect": {
      if (categories === null) return { ...base, kind: "unreadable" };

      const buckets = categories.map(({ value, count }) => ({
        label: value ?? NOT_ANSWERED,
        count,
        answered: value !== null,
      }));

      return {
        ...base,
        kind: "select",
        multiple: type === "MultiSelect",
        answered: applications - (categories.find(({ value }) => value === null)?.count ?? 0),
        buckets,
        shown: buckets.filter(({ answered }) => answered).slice(0, SHOWN_SLICES),
      };
    }

    case "Number":
      return { ...base, kind: "number", figures: numbers };

    case "Date":
      if (periods === null) return { ...base, kind: "unreadable" };

      return { ...base, kind: "date", ...fillMonths(periods) };

    default:
      return { ...base, kind: "unreadable" };
  }
}

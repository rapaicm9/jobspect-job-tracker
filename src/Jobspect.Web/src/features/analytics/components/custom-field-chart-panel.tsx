import Link from "next/link";

import { listCustomFieldDefinitions } from "@/features/applications";
import { formatMonth } from "@/lib/dates";
import { ChartFrame, FITS_ANYWHERE, OnlyTheLatest } from "@/ui/charts/chart-frame";
import { BarRows } from "@/ui/charts/bar-rows";
import { OverTime } from "@/ui/charts/charts";
import { Panel, PanelNote, PanelUnavailable } from "@/ui/panel";

import { SHOWN_SLICES } from "../breakdown";
import { isChartable, type CustomFieldChart, type MonthCount } from "../custom-field-chart";
import type { Failures } from "../failures";
import { applications, FEWEST_FOR_A_MEDIAN } from "../format";
import { readCustomFieldChart } from "../queries/read-custom-field-chart";
import { nameOf, type Scope } from "../scope";

import { FieldPicker } from "./field-picker";
import { Figure, Figures } from "./figure";
import { PendingRegion } from "./pending-region";

const TITLE = "Custom field";

export interface CustomFieldChartPanelProps {
  /** The field the URL names, or null for whichever comes first. */
  field: string | null;
  scope: Scope | null;
  /** What else on the page failed, for when this has. */
  failures: () => Promise<Failures>;
}

/** Reads its own data: which chart to ask for depends on the definitions. */
export async function CustomFieldChartPanel({
  field,
  scope,
  failures,
}: CustomFieldChartPanelProps) {
  const definitions = await listCustomFieldDefinitions();

  if (definitions.kind === "failed") {
    return (
      <Panel title={TITLE}>
        <PanelUnavailable subject="Your custom fields" isAlone={(await failures()) === "none"} />
      </Panel>
    );
  }

  const fields = definitions.items
    .filter(({ type }) => isChartable(type))
    .map(({ id, label, isArchived }) => ({
      id,
      // Still offered: archiving stops new answers and keeps the old ones.
      label: isArchived ? `${label} (archived)` : label,
    }));

  const wanted = field ?? fields[0]?.id;

  if (wanted === undefined) {
    return (
      <Panel title={TITLE}>
        <p className="text-sm text-muted-foreground">
          You have no select, number or date fields yet.{" "}
          <Link
            href="/settings/custom-fields"
            className="rounded-sm text-foreground underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-focus-ring"
          >
            Add a custom field
          </Link>
        </p>
      </Panel>
    );
  }

  const known = fields.some(({ id }) => id === wanted);
  const read = known
    ? await readCustomFieldChart(wanted, scope?.id ?? null)
    : { kind: "absent" as const };

  // The plan was read a moment ago and has changed since. The insights beside
  // this say what is locked.
  if (read.kind === "locked") return null;

  return (
    <Panel
      title={TITLE}
      action={fields.length > 0 && <FieldPicker fields={fields} selected={known ? wanted : ""} />}
    >
      <PendingRegion
        param="field"
        drawnFor={wanted}
        byDefault={fields[0]?.id ?? null}
        names={Object.fromEntries(fields.map(({ id, label }) => [id, label]))}
        none="the chart"
      >
        {read.kind === "loaded" ? (
          <Chart chart={read.chart} scope={scope} />
        ) : read.kind === "absent" ? (
          <PanelNote>That field cannot be charted. It may have been removed.</PanelNote>
        ) : (
          <PanelUnavailable subject="This chart" isAlone={(await failures()) === "none"} />
        )}
      </PendingRegion>
    </Panel>
  );
}

const numbers = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 2 });

function between(low: number, high: number): string {
  return `${numbers.format(low)} and ${numbers.format(high)}`;
}

function Chart({ chart, scope }: { chart: CustomFieldChart; scope: Scope | null }) {
  const all = applications(chart.applications);
  const of = scope === null ? all : `${all} in ${nameOf(scope)}`;

  switch (chart.kind) {
    case "select": {
      if (chart.shown.length === 0) {
        return <PanelNote>None of {of} has an answer for this.</PanelNote>;
      }

      return (
        <ChartFrame
          caption={[
            `${String(chart.answered)} of ${of} answered.`,
            chart.multiple &&
              "An application can have several answers, so these can add up to more.",
            chart.shown.length < chart.buckets.filter(({ answered }) => answered).length &&
              `The chart has the ${String(SHOWN_SLICES)} largest, and the table has them all.`,
          ]
            .filter((sentence) => sentence !== false)
            .join(" ")}
          table={{
            caption: `Applications by ${chart.label}`,
            columns: [chart.label, "Applications"],
            rows: chart.buckets.map(({ label, count, answered }) => ({
              key: answered ? `value:${label}` : "none",
              cells: [label, String(count)],
            })),
          }}
        >
          <BarRows
            rows={chart.shown.map(({ label, count }) => ({
              id: label,
              name: label,
              value: count,
              done: count,
              fill: "var(--chart-series)",
            }))}
          />
        </ChartFrame>
      );
    }

    case "number": {
      const { figures } = chart;
      if (figures === null) return <PanelNote>None of {of} has an answer for this.</PanelNote>;

      return (
        <div className="flex flex-col gap-4">
          <Figures>
            {/* The middle of a handful is one particular answer. */}
            {figures.answered >= FEWEST_FOR_A_MEDIAN && (
              <>
                <Figure name="The middle" value={numbers.format(figures.median)} />
                <Figure
                  name="Half are between"
                  value={between(figures.lowerQuartile, figures.upperQuartile)}
                />
              </>
            )}
            <Figure name="Lowest and highest" value={between(figures.minimum, figures.maximum)} />
          </Figures>
          <PanelNote>
            {figures.answered} of {of} answered.
          </PanelNote>
        </div>
      );
    }

    case "date": {
      if (chart.months.length === 0) {
        return <PanelNote>None of {of} has an answer for this.</PanelNote>;
      }

      const { answered, earlier } = chart;
      const toRow = ({ periodStart, count }: MonthCount) => ({
        key: periodStart,
        cells: [formatMonth(periodStart) ?? periodStart, String(count)],
      });

      return (
        <ChartFrame
          summary={`${chart.label}, by month: ${applications(answered)} over ${String(chart.months.length)} months.`}
          caption={
            <>
              {answered} of {of} answered.
              {earlier.length > 0 && " Earlier months are in the table."}
              {chart.months.length > FITS_ANYWHERE && <OnlyTheLatest what="months" />}
            </>
          }
          table={{
            caption: `${chart.label} by month`,
            columns: ["Month", "Applications"],
            rows: chart.months.toReversed().map(toRow),
            further: {
              name:
                earlier.length === 1
                  ? "1 earlier month"
                  : `${String(earlier.length)} earlier months`,
              rows: earlier.map(toRow),
            },
          }}
        >
          <OverTime
            shape="columns"
            span="month"
            data={chart.months.map(({ periodStart, count }) => ({
              label: formatMonth(periodStart) ?? periodStart,
              value: count,
            }))}
          />
        </ChartFrame>
      );
    }

    case "unreadable":
      return <PanelNote>This version does not know how to draw this field.</PanelNote>;
  }
}

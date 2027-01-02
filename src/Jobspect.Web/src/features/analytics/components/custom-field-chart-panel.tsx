import { listCustomFieldDefinitions } from "@/features/applications";
import { formatMonth } from "@/lib/dates";
import { ChartFrame, FITS_ANYWHERE, OnlyTheLatest } from "@/ui/charts/chart-frame";
import { BarRows } from "@/ui/charts/bar-rows";
import { OverTime } from "@/ui/charts/charts";
import { Panel, PanelNote, PanelUnavailable } from "@/ui/panel";

import { isChartable, type CustomFieldChart } from "../custom-field-chart";
import type { Failures } from "../failures";
import { applications } from "../format";
import { readCustomFieldChart } from "../queries/read-custom-field-chart";
import { nameOf, type Scope } from "../scope";

import { FieldPicker } from "./field-picker";
import { Figure } from "./figure";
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
        <PanelNote>
          Select, number and date fields can be charted, and this account has none yet.
        </PanelNote>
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

function Chart({ chart, scope }: { chart: CustomFieldChart; scope: Scope | null }) {
  const all = applications(chart.applications);
  const of = scope === null ? all : `${all} in ${nameOf(scope)}`;

  switch (chart.kind) {
    case "select": {
      if (chart.buckets.length === 0) return <PanelNote>Nothing recorded yet.</PanelNote>;

      return (
        <ChartFrame
          caption={[
            `From ${of}.`,
            chart.multiple &&
              "One application can have several answers, so these can add up to more.",
            chart.shown.length < chart.buckets.length &&
              "The largest are drawn and the rest are in the table.",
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
            rows={chart.shown.map(({ label, count, answered }) => ({
              id: answered ? `value:${label}` : "none",
              name: label,
              value: count,
              done: count,
              fill: answered ? "var(--chart-series)" : "var(--chart-neutral)",
            }))}
          />
        </ChartFrame>
      );
    }

    case "number": {
      const { figures } = chart;
      if (figures === null) return <PanelNote>None of {of} has an answer for this.</PanelNote>;

      return (
        <div className="flex max-w-md flex-col gap-4">
          <dl className="flex flex-col gap-3">
            <Figure name="Lowest" value={numbers.format(figures.minimum)} />
            <Figure name="Lower quarter" value={numbers.format(figures.lowerQuartile)} />
            <Figure name="Median" value={numbers.format(figures.median)} />
            <Figure name="Upper quarter" value={numbers.format(figures.upperQuartile)} />
            <Figure name="Highest" value={numbers.format(figures.maximum)} />
          </dl>
          <PanelNote>
            {figures.answered} of {of} answered. Half the answers fall between the two quarters.
          </PanelNote>
        </div>
      );
    }

    case "date": {
      if (chart.months.length === 0) {
        return <PanelNote>None of {of} has an answer for this.</PanelNote>;
      }

      const answered = chart.recorded.reduce((sum, { count }) => sum + count, 0);

      return (
        <ChartFrame
          summary={`${chart.label}, by month: ${applications(answered)} over ${String(chart.months.length)} months.`}
          caption={
            <>
              {answered} of {of} answered.
              {chart.earlier > 0 && " Earlier months are in the table."}
              {chart.months.length > FITS_ANYWHERE && <OnlyTheLatest what="months" />}
            </>
          }
          table={{
            caption: `${chart.label} by month`,
            columns: ["Month", "Applications"],
            rows: chart.recorded.map(({ periodStart, count }) => ({
              key: periodStart,
              cells: [formatMonth(periodStart) ?? periodStart, String(count)],
            })),
          }}
        >
          <OverTime
            shape="columns"
            unit="applications"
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

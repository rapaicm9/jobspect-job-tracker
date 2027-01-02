import { ChartFrame } from "@/ui/charts/chart-frame";
import { Bars } from "@/ui/charts/charts";
import { Panel, PanelNote, PanelUnavailable } from "@/ui/panel";

import { describePipeline, describeUnplaced } from "../pipeline";
import type { OverviewRead } from "../queries/read-overview";
import { STAGE_FILL } from "../stage-fill";

export function OverviewPanel({ read }: { read: OverviewRead }) {
  if (read.kind === "failed") {
    return (
      <Panel title="Where applications are now">
        <PanelUnavailable subject="The stage counts" />
      </Panel>
    );
  }

  const { overview } = read;

  if (overview.total === 0) {
    return (
      <Panel title="Where applications are now">
        <PanelNote>Nothing recorded yet. Your stages will be counted here.</PanelNote>
      </Panel>
    );
  }

  return (
    <Panel title="Where applications are now">
      <div className="flex flex-col gap-4">
        <p className="flex items-baseline gap-2">
          <span className="text-2xl font-semibold text-foreground tabular-nums">
            {overview.total}
          </span>
          <span className="text-sm text-muted-foreground">applied to in total</span>
        </p>

        <ChartFrame
          summary={`Where applications are now: ${describePipeline(overview)}`}
          caption={describeUnplaced(overview.unplaced) ?? undefined}
          table={{
            caption: "Applications by stage",
            columns: ["Stage", "Applications"],
            rows: overview.stages.map(({ stage, count }) => ({
              key: stage,
              cells: [stage, String(count)],
            })),
          }}
        >
          <Bars
            data={overview.stages.map(({ stage, count }) => ({
              id: stage,
              label: stage,
              value: count,
              valueLabel: String(count),
              fill: STAGE_FILL[stage],
            }))}
          />
        </ChartFrame>
      </div>
    </Panel>
  );
}

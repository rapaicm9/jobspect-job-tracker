import { ChartFrame } from "@/ui/charts/chart-frame";
import { Bars } from "@/ui/charts/charts";
import { Panel } from "@/ui/panel";

import { applications, formatShare } from "../format";
import { largestDrop, type FunnelStep } from "../funnel";
import { STAGE_FILL } from "../stage-fill";

function withShare(step: FunnelStep): string {
  const share = formatShare(step.share);
  return share === null ? String(step.count) : `${String(step.count)} (${share})`;
}

export function FunnelPanel({ steps }: { steps: FunnelStep[] }) {
  const drop = largestDrop(steps);

  return (
    <Panel title="Funnel">
      <ChartFrame
        summary={`How far applications got: ${steps.map((step) => `${step.stage} ${withShare(step)}`).join(", ")}.`}
        caption={
          <>
            {drop !== null && (
              <span className="block text-foreground">
                Largest drop: {applications(drop.lost)} between {drop.from} and {drop.to}.
              </span>
            )}
            Percentages are of everything applied to. Each stage counts the first time it was
            reached, and an application can skip one, so a later stage can hold more than the one
            before it.
          </>
        }
        table={{
          caption: "Applications that reached each stage",
          columns: ["Stage", "Reached", "Of all applied"],
          rows: steps.map((step) => ({
            key: step.stage,
            cells: [step.stage, String(step.count), formatShare(step.share) ?? "Not enough data"],
          })),
        }}
      >
        <Bars
          data={steps.map((step) => ({
            id: step.stage,
            label: step.stage,
            value: step.count,
            valueLabel: withShare(step),
            fill: STAGE_FILL[step.stage],
          }))}
        />
      </ChartFrame>
    </Panel>
  );
}

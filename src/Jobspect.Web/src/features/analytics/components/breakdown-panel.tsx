import { ChartFrame } from "@/ui/charts/chart-frame";
import { Bars } from "@/ui/charts/charts";
import { Panel, PanelNote } from "@/ui/panel";

import type { Breakdown, Slice } from "../breakdown";
import { formatShare } from "../format";

function withShare(slice: Slice): string {
  const share = formatShare(slice.share);
  return share === null ? String(slice.count) : `${String(slice.count)} (${share})`;
}

/** A label is the user's own text, so it cannot be told from the absence of one. */
function idOf({ recorded, label }: Slice): string {
  return recorded ? `value:${label}` : "none";
}

export interface BreakdownPanelProps {
  title: string;
  noun: string;
  breakdown: Breakdown;
}

export function BreakdownPanel({ title, noun, breakdown }: BreakdownPanelProps) {
  const { all, shown, hidden } = breakdown;

  return (
    <Panel title={title}>
      {all.length === 0 ? (
        <PanelNote>Nothing recorded yet.</PanelNote>
      ) : (
        <ChartFrame
          summary={`Applications by ${noun}: ${shown.map((slice) => `${slice.label} ${withShare(slice)}`).join(", ")}.`}
          caption={
            hidden > 0
              ? `The largest are drawn. ${hidden === 1 ? "1 more is" : `${String(hidden)} more are`} in the table.`
              : undefined
          }
          table={{
            caption: `Applications by ${noun}`,
            columns: [title, "Applications", "Share"],
            rows: all.map((slice) => ({
              key: idOf(slice),
              cells: [
                slice.label,
                String(slice.count),
                formatShare(slice.share) ?? "Not enough data",
              ],
            })),
          }}
        >
          <Bars
            data={shown.map((slice) => ({
              id: idOf(slice),
              label: slice.label,
              value: slice.count,
              valueLabel: withShare(slice),
              fill: slice.recorded ? "var(--chart-series)" : "var(--chart-neutral)",
            }))}
          />
        </ChartFrame>
      )}
    </Panel>
  );
}

import { ChartFrame } from "@/ui/charts/chart-frame";
import { BarRows } from "@/ui/charts/bar-rows";
import { Panel, PanelNote } from "@/ui/panel";

import type { Breakdown, Slice } from "../breakdown";
import type { Scope } from "../scope";

import { ScopeName } from "./scope-name";

function sentAndReplied({ count, replied }: Slice): string {
  return `${String(count)} sent, ${String(replied)} replied`;
}

/** A label is the user's own text, so it cannot be told from the absence of one. */
function idOf({ recorded, label }: Slice): string {
  return recorded ? `value:${label}` : "none";
}

export interface BreakdownPanelProps {
  title: string;
  noun: string;
  breakdown: Breakdown;
  scope: Scope | null;
}

export function BreakdownPanel({ title, noun, breakdown, scope }: BreakdownPanelProps) {
  const { all, shown, hidden } = breakdown;

  return (
    <Panel title={title} action={<ScopeName scope={scope} />}>
      {all.length === 0 ? (
        <PanelNote>Nothing recorded yet.</PanelNote>
      ) : (
        <ChartFrame
          caption={`The solid part is what got a reply, and a rejection counts as one.${
            hidden > 0
              ? ` The largest are drawn. ${hidden === 1 ? "1 more is" : `${String(hidden)} more are`} in the table.`
              : ""
          }`}
          table={{
            caption: `Applications by ${noun}`,
            columns: [title, "Sent", "Replied"],
            rows: all.map((slice) => ({
              key: idOf(slice),
              cells: [slice.label, String(slice.count), String(slice.replied)],
            })),
          }}
        >
          <BarRows
            rows={shown.map((slice) => {
              const fill = slice.recorded ? "var(--chart-series)" : "var(--chart-neutral)";

              return {
                id: idOf(slice),
                name: slice.label,
                value: sentAndReplied(slice),
                done: slice.replied,
                open: slice.count - slice.replied,
                fill,
                tint: `color-mix(in oklab, ${fill} 16%, var(--card))`,
              };
            })}
          />
        </ChartFrame>
      )}
    </Panel>
  );
}

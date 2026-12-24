"use client";

// Recharts measures its container and holds its own state, neither of which a
// Server Component can do.

import { Bar, BarChart, LabelList, ResponsiveContainer, XAxis, YAxis } from "recharts";

import { BarShape } from "./bar-shape";
import { atLeastOne, type BarDatum } from "./types";

const LONGEST_LABEL = 16;

function shorten(label: string): string {
  return label.length > LONGEST_LABEL ? `${label.slice(0, LONGEST_LABEL - 1)}…` : label;
}

export default function BarCanvas({ data }: { data: BarDatum[] }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart
        data={data}
        layout="vertical"
        accessibilityLayer={false}
        barCategoryGap={6}
        // Room for the value beside the longest bar.
        margin={{ top: 0, right: 88, bottom: 0, left: 0 }}
      >
        <XAxis type="number" hide domain={[0, atLeastOne]} allowDecimals={false} />
        <YAxis
          type="category"
          dataKey="id"
          width={128}
          axisLine={false}
          tickLine={false}
          interval={0}
          tick={{ fill: "var(--foreground)", fontSize: 13 }}
          tickFormatter={(id: string) =>
            shorten(data.find((datum) => datum.id === id)?.label ?? "")
          }
        />
        {/* Each datum carries its own `fill`, which Recharts reads per bar. */}
        <Bar dataKey="value" shape={BarShape} isAnimationActive={false} radius={2}>
          <LabelList dataKey="valueLabel" position="right" fill="var(--foreground)" fontSize={13} />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

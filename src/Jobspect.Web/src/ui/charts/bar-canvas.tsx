"use client";

// Recharts measures its container and holds its own state, neither of which a
// Server Component can do.

import { Bar, BarChart, LabelList, ResponsiveContainer, XAxis, YAxis } from "recharts";

import { BarShape } from "./bar-shape";
import { labelOf } from "./labels";
import { atLeastOne, type BarDatum } from "./types";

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
          tickFormatter={labelOf(data)}
        />
        {/* Each datum carries its own `fill`, which Recharts reads per bar. */}
        <Bar dataKey="value" shape={BarShape} isAnimationActive={false} radius={2}>
          <LabelList dataKey="valueLabel" position="right" fill="var(--foreground)" fontSize={13} />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

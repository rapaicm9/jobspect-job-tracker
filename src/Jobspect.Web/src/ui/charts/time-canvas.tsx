"use client";

// Client-only for the reason bar-canvas is.

import {
  Bar,
  BarChart,
  LabelList,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { BarShape } from "./bar-shape";
import { atLeastOne, type TimeDatum } from "./types";

export interface TimeCanvasProps {
  data: TimeDatum[];
  shape: "line" | "columns";
  /** What one value counts, for the tooltip. */
  unit: string;
  /** `from` is the first point it applies to, by its place in the data. */
  reference?: { value: number; label: string; from: number };
}

/** Long enough to be seen as a line, when it applies to the last point alone. */
const SHORTEST_REFERENCE = 16;

const TICK = { fill: "var(--muted-foreground)", fontSize: 12 };

export default function TimeCanvas({ data, shape, unit, reference }: TimeCanvasProps) {
  const axes = (
    <>
      <XAxis
        dataKey="label"
        axisLine={{ stroke: "var(--border-strong)" }}
        tickLine={false}
        tick={TICK}
        minTickGap={16}
      />
      <YAxis hide allowDecimals={false} domain={[0, atLeastOne]} />
      {/* An extra for a pointer. Every value is already on its mark. */}
      <Tooltip
        isAnimationActive={false}
        cursor={{ stroke: "var(--border-strong)", fill: "var(--muted)" }}
        formatter={(value) => [String(value), unit]}
        contentStyle={{
          background: "var(--popover)",
          borderColor: "var(--border)",
          borderRadius: 8,
          color: "var(--popover-foreground)",
          fontSize: 13,
        }}
      />
    </>
  );

  const values = (
    <LabelList
      dataKey="value"
      position="top"
      offset={8}
      fill="var(--foreground)"
      fontSize={12}
      // The panel's own colour behind each figure, so a line passing under one
      // does not strike it out.
      stroke="var(--card)"
      strokeWidth={4}
      paintOrder="stroke"
    />
  );
  const margin = {
    top: 24,
    // The reference is named beside the plot, where no point can land on it.
    right: reference === undefined ? 16 : 64,
    bottom: 0,
    left: 16,
  };

  return (
    <ResponsiveContainer width="100%" height="100%">
      {shape === "line" ? (
        <LineChart data={data} accessibilityLayer={false} margin={margin}>
          {axes}
          {reference !== undefined && (
            <ReferenceLine
              y={reference.value}
              ifOverflow="extendDomain"
              stroke="var(--chart-neutral)"
              strokeWidth={2}
              strokeDasharray="6 4"
              shape={({ x1, x2, y1 }: { x1: number; x2: number; y1: number }) => {
                const start = x1 + ((x2 - x1) * reference.from) / Math.max(1, data.length - 1);
                return (
                  <line
                    className="recharts-reference-line-line"
                    x1={Math.min(start, x2 - SHORTEST_REFERENCE)}
                    x2={x2}
                    y1={y1}
                    y2={y1}
                    stroke="var(--chart-neutral)"
                    strokeWidth={2}
                    strokeDasharray="6 4"
                  />
                );
              }}
              label={{
                value: reference.label,
                position: "right",
                fill: "var(--foreground)",
                fontSize: 12,
              }}
            />
          )}
          <Line
            dataKey="value"
            type="linear"
            stroke="var(--chart-series)"
            strokeWidth={2}
            dot={{ r: 3, fill: "var(--chart-series)" }}
            isAnimationActive={false}
          >
            {values}
          </Line>
        </LineChart>
      ) : (
        <BarChart data={data} accessibilityLayer={false} margin={margin}>
          {axes}
          <Bar
            dataKey="value"
            shape={BarShape}
            fill="var(--chart-series)"
            radius={2}
            isAnimationActive={false}
          >
            {values}
          </Bar>
        </BarChart>
      )}
    </ResponsiveContainer>
  );
}

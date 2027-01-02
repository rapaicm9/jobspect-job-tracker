"use client";

// Client-only for the reason bar-canvas is.

import {
  Bar,
  BarChart,
  LabelList,
  ResponsiveContainer,
  XAxis,
  YAxis,
  type BarShapeProps,
  type LabelProps,
} from "recharts";

import { labelOf } from "./labels";
import { atLeastOne, type SplitDatum } from "./types";

type Part = "done" | "open" | "stopped" | "rest";

const PARTS: Part[] = ["done", "open", "stopped", "rest"];

/** Between one part and the next, so that two outlines never share an edge. */
const GAP = 2;

/** A count of one out of hundreds still has to be there to see. */
const LEAST = 2;

/** Room for two digits and the corners either side of them. */
const LEAST_FOR_A_VALUE = 36;

/** The corners of the brand mark, as much of each one curve as in the logo. */
function cornersPath(x: number, y: number, width: number, height: number): string {
  const arm = Math.min(12, width / 2 - 1, height / 2 - 1);
  const curve = arm * 0.45;
  const [right, bottom] = [x + width, y + height];

  return [
    `M${String(x)},${String(y + arm)}V${String(y + curve)}Q${String(x)},${String(y)} ${String(x + curve)},${String(y)}H${String(x + arm)}`,
    `M${String(right - arm)},${String(y)}H${String(right - curve)}Q${String(right)},${String(y)} ${String(right)},${String(y + curve)}V${String(y + arm)}`,
    `M${String(right)},${String(bottom - arm)}V${String(bottom - curve)}Q${String(right)},${String(bottom)} ${String(right - curve)},${String(bottom)}H${String(right - arm)}`,
    `M${String(x + arm)},${String(bottom)}H${String(x + curve)}Q${String(x)},${String(bottom)} ${String(x)},${String(bottom - curve)}V${String(bottom - arm)}`,
  ].join("");
}

function PartShape({ part, ...props }: BarShapeProps & { part: Part }) {
  const { x, y, height } = props;
  const datum = props.payload as SplitDatum;
  if (datum[part] === 0) return null;

  const width = Math.max(LEAST, props.width - GAP);

  if (part === "stopped" && datum.marked) {
    return (
      <g data-part="stall">
        <path
          d={cornersPath(x + 3, y + 1, Math.max(LEAST, width - 4), height - 2)}
          fill="none"
          stroke="var(--primary)"
          strokeWidth={2}
        />
        {width >= LEAST_FOR_A_VALUE && (
          <text
            x={x + width / 2 + 1}
            y={y + height / 2}
            textAnchor="middle"
            dominantBaseline="central"
            fill="var(--foreground)"
            fontSize={14}
            fontWeight={600}
          >
            {datum.stopped}
          </text>
        )}
      </g>
    );
  }

  const outlined = part === "open" || part === "stopped";
  const inset = outlined ? 0.5 : 0;

  return (
    <rect
      data-part={part}
      x={x + inset}
      y={y + inset}
      width={Math.max(LEAST, width - inset * 2)}
      height={height - inset * 2}
      rx={2}
      fill={
        part === "done"
          ? datum.fill
          : part === "open"
            ? datum.tint
            : part === "rest"
              ? datum.restFill
              : "none"
      }
      stroke={
        part === "open" ? datum.fill : part === "stopped" ? "var(--border-strong)" : undefined
      }
    />
  );
}

/** On one line. Recharts breaks its own label wherever it thinks the room ends. */
function Value({ x, y, width, height, value }: LabelProps) {
  return (
    <text
      x={Number(x) + Number(width) + 5}
      y={Number(y) + Number(height) / 2}
      dominantBaseline="central"
      fill="var(--foreground)"
      fontSize={13}
    >
      {value}
    </text>
  );
}

export interface SplitCanvasProps {
  data: SplitDatum[];
  /** In pixels, for the longest label and the longest value there can be. */
  labelWidth: number;
  valueWidth: number;
}

export default function SplitCanvas({ data, labelWidth, valueWidth }: SplitCanvasProps) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart
        data={data}
        layout="vertical"
        accessibilityLayer={false}
        barCategoryGap={8}
        margin={{ top: 0, right: valueWidth, bottom: 0, left: 0 }}
      >
        <XAxis type="number" hide domain={[0, atLeastOne]} allowDecimals={false} />
        <YAxis
          type="category"
          dataKey="id"
          width={labelWidth}
          axisLine={false}
          tickLine={false}
          interval={0}
          tick={{ fill: "var(--foreground)", fontSize: 13 }}
          tickFormatter={labelOf(data)}
        />
        {PARTS.map((part) => (
          <Bar
            key={part}
            dataKey={part}
            stackId="parts"
            shape={(props: BarShapeProps) => <PartShape {...props} part={part} />}
            isAnimationActive={false}
          >
            {/* On the last part, so that it stands after the whole bar. */}
            {part === "rest" && <LabelList dataKey="valueLabel" content={Value} />}
          </Bar>
        ))}
      </BarChart>
    </ResponsiveContainer>
  );
}

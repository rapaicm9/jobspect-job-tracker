"use client";

// Client-only for the reason bar-canvas is.

import {
  Bar,
  BarChart,
  LabelList,
  Line,
  LineChart,
  ReferenceLine,
  Tooltip,
  XAxis,
  YAxis,
  type LabelProps,
} from "recharts";

import { BarShape } from "./bar-shape";
import { atLeastOne, type TimeDatum } from "./types";
import { useBox, type Box } from "./use-box";

export interface TimeCanvasProps {
  data: TimeDatum[];
  shape: "line" | "columns";
  /** What one point stands for. A week goes by the day it began. */
  span: "week" | "month";
  /** `from` is the first point it applies to, by its place in the data. */
  reference?: { value: number; label: string; from: number };
}

/** Long enough to be seen as a line, when it applies to the last point alone. */
const SHORTEST_REFERENCE = 16;

/** From one point to the next, in rem. Two figures side by side need this much. */
const LEAST_PER_POINT = 1.2;

/** In rem, so that the first and the last date stay on the page. */
const HALF_A_DATE = 1.375;

/** From one date to the next, in rem. "Sept 2026" is longer than "14 Sept". */
const DATE_NEEDS = { week: 3.5, month: 4.75 };

const TICK = { fill: "var(--muted-foreground)", fontSize: "0.75rem" };

export default function TimeCanvas(props: TimeCanvasProps) {
  const [ref, box] = useBox();

  return (
    <div ref={ref} className="size-full">
      {box !== null && <Drawing {...props} box={box} />}
    </div>
  );
}

function Drawing({
  data: all,
  shape,
  span,
  reference: asked,
  box: { width, height, rem },
}: TimeCanvasProps & { box: Box }) {
  // Beside the plot, where no point can land on it, as long as that leaves a plot.
  const isNamedBeside = width >= 14 * rem;
  const margin = {
    top: 1.5 * rem,
    right: (asked !== undefined && isNamedBeside ? 4 : HALF_A_DATE) * rem,
    bottom: 0,
    left: HALF_A_DATE * rem,
  };
  const room = width - margin.left - margin.right;
  // The latest that fit. The table has the rest.
  const shown = Math.max(2, Math.floor(room / (LEAST_PER_POINT * rem)) + 1);
  const data = all.slice(-shown);
  const reference =
    asked === undefined
      ? undefined
      : { ...asked, from: Math.max(0, asked.from - (all.length - data.length)) };

  const axes = (
    <>
      <XAxis
        dataKey="label"
        axisLine={{ stroke: "var(--border-strong)" }}
        tickLine={false}
        tick={TICK}
        height={1.875 * rem}
        interval={0}
        ticks={datesFor(data, room / (DATE_NEEDS[span] * rem))}
      />
      <YAxis hide allowDecimals={false} domain={[0, atLeastOne]} />
      {/* An extra for a pointer. Every value is already on its mark, and this has the
          date of the ones the axis has no room for. */}
      <Tooltip
        isAnimationActive={false}
        cursor={{ stroke: "var(--border-strong)", fill: "var(--muted)" }}
        // Over the plot. Beside its point it hides the figures of the next ones.
        position={{ y: -8 }}
        allowEscapeViewBox={{ x: false, y: true }}
        content={({ active, payload, label }) => {
          const count = payload[0]?.value;
          if (!active || count === undefined) return null;

          return (
            <p className="rounded-lg border border-border-strong bg-popover px-2.5 py-1 shadow-md text-sm whitespace-nowrap text-popover-foreground">
              {span === "week" && "Week of "}
              {label}: {count} {Number(count) === 1 ? "application" : "applications"}
            </p>
          );
        }}
      />
    </>
  );

  const values = (
    <LabelList
      dataKey="value"
      content={(props: LabelProps) => <Figure {...props} data={data} rem={rem} height={height} />}
    />
  );

  const size = { width, height };

  return shape === "line" ? (
    <LineChart {...size} data={data} accessibilityLayer={false} margin={margin}>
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
            position: isNamedBeside ? "right" : "insideBottomLeft",
            fill: "var(--foreground)",
            fontSize: "0.75rem",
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
    <BarChart {...size} data={data} accessibilityLayer={false} margin={margin}>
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
  );
}

/**
 * The dates the axis prints: the last, every so many before it, and the first. Evenly
 * spaced from the end, because the end is now. The one the first would run into goes.
 */
function datesFor(data: TimeDatum[], fit: number): string[] {
  const last = data.length - 1;
  const step = Math.max(1, Math.ceil(last / Math.max(1, fit)));
  const at = data.map((_, index) => index).filter((index) => (last - index) % step === 0);
  if (at[0] !== 0) at.splice(0, at.length > 1 ? 1 : 0, 0);

  return at.flatMap((index) => data[index]?.label ?? []);
}

interface FigureProps extends LabelProps {
  data: TimeDatum[];
  rem: number;
  height: number;
}

/**
 * The figure over its mark, or under a point that is lower than both beside it, where
 * the line goes up on either side of anything over it. A figure of nothing stays over
 * its point, because the axis is under it.
 */
function Figure({ x, y, width, value, index, data, rem, height }: FigureProps) {
  if (index === undefined) return null;

  const at = Number(value);
  const before = data[index - 1]?.value;
  const after = data[index + 1]?.value;
  const isLow = before !== undefined && after !== undefined && before > at && after > at;
  const axis = height - 1.875 * rem;
  const isUnder = isLow && axis - Number(y) > 1.5 * rem;

  return (
    <text
      x={Number(x) + Number(width ?? 0) / 2}
      y={Number(y) + (isUnder ? 1.25 : -0.5) * rem}
      textAnchor="middle"
      fill="var(--foreground)"
      fontSize="0.75rem"
      // The panel's own colour behind each figure, so a line passing under one
      // does not strike it out.
      stroke="var(--card)"
      strokeWidth={4}
      paintOrder="stroke"
    >
      {value}
    </text>
  );
}

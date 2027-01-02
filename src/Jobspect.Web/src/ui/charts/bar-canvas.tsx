"use client";

// Recharts measures its container and holds its own state, neither of which a
// Server Component can do.

import { Bar, BarChart, XAxis, YAxis, type BarShapeProps } from "recharts";

import { atLeastOne, type BarDatum } from "./types";
import { useBox } from "./use-box";

type Part = "done" | "open" | "stopped" | "rest";

const PARTS: Part[] = ["done", "open", "stopped", "rest"];

/** Between one part and the next, so that two outlines never share an edge. */
const GAP = 2;

/** A count of one out of hundreds still has to be there to see. */
const LEAST = 2;

/** Room for two digits and the corners either side of them, in rem. */
const LEAST_FOR_A_VALUE = 2.25;

/** How thick a bar is, in rem. Under its name there is less height to spend. */
const THICKNESS = { beside: 1.25, tall: 1.5, below: 0.75 };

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

/** Where each name is, and whether its bar goes beside it or under it. */
interface Rows {
  rows: { top: number; height: number }[];
  isBelow: boolean;
}

function rowsBeside(element: HTMLElement): Rows {
  const top = element.getBoundingClientRect().top;
  const chart = element.closest("[data-bar-rows]");
  const bars = element.closest("[data-bars]");

  return {
    rows: [...(chart?.querySelectorAll("[data-row]") ?? [])].map((row) => {
      const box = row.getBoundingClientRect();
      return { top: box.top - top, height: box.height };
    }),
    isBelow: bars !== null && getComputedStyle(bars).position === "absolute",
  };
}

interface PartShapeProps extends BarShapeProps, Rows {
  part: Part;
  thickness: number;
  rem: number;
}

function PartShape({ part, thickness, rows, isBelow, rem, ...props }: PartShapeProps) {
  const datum = props.payload as BarDatum;
  const row = rows[props.index];
  if ((datum[part] ?? 0) === 0 || row === undefined) return null;

  const { x } = props;
  const y = row.top + (isBelow ? row.height - thickness : (row.height - thickness) / 2);
  const height = thickness;
  const width = Math.max(LEAST, props.width - GAP);

  if (part === "stopped" && datum.marked === true) {
    return (
      <g data-part="stall">
        <path
          d={cornersPath(x + 3, y + 1, Math.max(LEAST, width - 4), height - 2)}
          fill="none"
          stroke="var(--primary)"
          strokeWidth={2}
        />
        {!isBelow && width >= LEAST_FOR_A_VALUE * rem && (
          <text
            x={x + width / 2 + 1}
            y={y + height / 2}
            textAnchor="middle"
            dominantBaseline="central"
            fill="var(--foreground)"
            fontSize="0.875rem"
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

export interface BarCanvasProps {
  data: BarDatum[];
  /** What a full-width bar stands for, where two charts are read against each other. */
  max?: number;
  /** Thicker, for the one chart a screen is about. */
  tall?: boolean;
}

/**
 * The bars and nothing else. `BarRows` has their names and figures, and each bar is
 * drawn where its row turned out to be.
 */
export default function BarCanvas({ data, max, tall = false }: BarCanvasProps) {
  const [ref, box] = useBox(rowsBeside);

  return (
    <div ref={ref} className="size-full">
      {box !== null && (
        <BarChart
          width={box.width}
          height={box.height}
          data={data}
          layout="vertical"
          accessibilityLayer={false}
          // Printed at the width of the paper, with the rows where they are.
          {...{ preserveAspectRatio: "none" }}
          barCategoryGap={0}
          margin={{ top: 0, right: 0, bottom: 0, left: 0 }}
        >
          <XAxis type="number" hide domain={[0, max ?? atLeastOne]} allowDecimals={false} />
          <YAxis type="category" dataKey="id" hide interval={0} />
          {PARTS.map((part) => (
            <Bar
              key={part}
              dataKey={part}
              stackId="parts"
              shape={(props: BarShapeProps) => (
                <PartShape
                  {...props}
                  part={part}
                  rows={box.rows}
                  isBelow={box.isBelow}
                  thickness={THICKNESS[box.isBelow ? "below" : tall ? "tall" : "beside"] * box.rem}
                  rem={box.rem}
                />
              )}
              isAnimationActive={false}
            />
          ))}
        </BarChart>
      )}
    </div>
  );
}

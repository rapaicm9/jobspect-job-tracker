"use client";

// Drawn in the browser only. Recharts sizes its container with a style attribute,
// which the content security policy drops from server HTML - it would arrive with
// no height and draw nothing. Set from script the same style is allowed.
//
// Loading them here also keeps Recharts out of every route that has no chart.

import dynamic from "next/dynamic";

import { cn } from "@/lib/utils";
import { Skeleton } from "@/ui/skeleton";

import type { BarCanvasProps } from "./bar-canvas";
import type { SplitCanvasProps } from "./split-canvas";
import type { TimeCanvasProps } from "./time-canvas";

function Waiting() {
  return <Skeleton className="size-full" />;
}

/**
 * Stands in when the drawing code could not be fetched. Without it the failure
 * reaches the route's error boundary and takes the figures down with the picture.
 */
function Missing() {
  return (
    <p className="flex size-full items-center text-sm text-muted-foreground">
      This chart could not be drawn. The same figures are below it.
    </p>
  );
}

const BarCanvas = dynamic(
  () =>
    import("./bar-canvas").catch(() => ({
      default: Missing as typeof import("./bar-canvas").default,
    })),
  { ssr: false, loading: Waiting },
);

const SplitCanvas = dynamic(
  () =>
    import("./split-canvas").catch(() => ({
      default: Missing as typeof import("./split-canvas").default,
    })),
  { ssr: false, loading: Waiting },
);

const TimeCanvas = dynamic(
  () =>
    import("./time-canvas").catch(() => ({
      default: Missing as typeof import("./time-canvas").default,
    })),
  { ssr: false, loading: Waiting },
);

/** Whole class strings, because Tailwind reads the source for literals. */
const HEIGHT_BY_ROWS = [
  "h-8",
  "h-8",
  "h-16",
  "h-24",
  "h-32",
  "h-40",
  "h-48",
  "h-56",
  "h-64",
  "h-72",
  "h-80",
];

function heightOf(rows: unknown[]): string | undefined {
  return HEIGHT_BY_ROWS[Math.min(rows.length, HEIGHT_BY_ROWS.length - 1)];
}

/**
 * Horizontal bars, one row each, labelled on both ends. Without their names they
 * are as tall as whatever holds the names is.
 */
export function Bars(props: BarCanvasProps) {
  return (
    <div className={cn("w-full", props.unnamed ? "h-full" : heightOf(props.data))}>
      <BarCanvas {...props} />
    </div>
  );
}

export interface SplitBarsProps extends SplitCanvasProps {
  /** Taller bars, for the four stages of the one chart the screen is about. */
  tall?: boolean;
}

/** Horizontal bars, each split into what became of the whole it stands for. */
export function SplitBars({ tall = false, ...props }: SplitBarsProps) {
  return (
    <div className={cn("w-full", tall ? "h-40" : heightOf(props.data))}>
      <SplitCanvas {...props} />
    </div>
  );
}

/** Counts over time, as a line or as columns. */
export function OverTime(props: TimeCanvasProps) {
  return (
    <div className="h-56 w-full">
      <TimeCanvas {...props} />
    </div>
  );
}

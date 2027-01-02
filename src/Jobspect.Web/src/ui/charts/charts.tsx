"use client";

// Drawn in the browser only. Recharts sizes its container with a style attribute,
// which the content security policy drops from server HTML - it would arrive with
// no height and draw nothing. Set from script the same style is allowed.
//
// Loading them here also keeps Recharts out of every route that has no chart.

import dynamic from "next/dynamic";

import { Skeleton } from "@/ui/skeleton";

import type { BarCanvasProps } from "./bar-canvas";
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

const TimeCanvas = dynamic(
  () =>
    import("./time-canvas").catch(() => ({
      default: Missing as typeof import("./time-canvas").default,
    })),
  { ssr: false, loading: Waiting },
);

/** The bars of a chart, as big as what they are put in. `BarRows` puts them there. */
export function Bars(props: BarCanvasProps) {
  return <BarCanvas {...props} />;
}

/** Counts over time, as a line or as columns. */
export function OverTime(props: TimeCanvasProps) {
  return (
    <div className="h-56 w-full">
      <TimeCanvas {...props} />
    </div>
  );
}

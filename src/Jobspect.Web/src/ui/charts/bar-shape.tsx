"use client";

import { Rectangle, type BarShapeProps } from "recharts";

/**
 * The ordinary bar. Naming a shape at all is the point: without one Recharts
 * drops a bar of zero, and its label with it, so a count of nothing would be a
 * row with no figure rather than a row that says 0.
 */
export function BarShape(props: BarShapeProps) {
  return <Rectangle {...props} />;
}

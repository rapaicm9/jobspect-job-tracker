export interface BarDatum {
  /** Identifies the bar. Two bars can share a label. */
  id: string;
  label: string;
  value: number;
  /** What is printed beside the bar. */
  valueLabel: string;
  /** A token reference: `var(--stage-offer)`. */
  fill: string;
}

/** One bar in up to four parts, drawn in this order. */
export interface SplitDatum {
  id: string;
  label: string;
  /** What the whole bar comes to, printed after it. */
  valueLabel: string;
  /** Drawn solid in `fill`. */
  done: number;
  /** Drawn in `tint`, outlined in `fill`. */
  open: number;
  /** Drawn as an outline with nothing in it. */
  stopped: number;
  /** Drawn solid in `restFill`. */
  rest: number;
  fill: string;
  tint: string;
  restFill: string;
  /** Puts the corners round the stopped part and prints its value. One at most. */
  marked: boolean;
}

export interface TimeDatum {
  label: string;
  value: number;
}

/** An axis from zero to zero has no scale, so an all-zero chart gets one of 1. */
export function atLeastOne(max: number): number {
  return Math.max(1, max);
}

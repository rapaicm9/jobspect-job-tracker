/** One bar in up to four parts, drawn in this order. */
export interface BarDatum {
  id: string;
  /** Drawn solid in `fill`. */
  done: number;
  /** Drawn in `tint`, outlined in `fill`. */
  open?: number;
  /** Drawn as an outline with nothing in it. */
  stopped?: number;
  /** Drawn solid in `restFill`. */
  rest?: number;
  /** A token reference: `var(--stage-offer)`. */
  fill: string;
  tint?: string;
  restFill?: string;
  /** Puts the corners round the stopped part and prints its value. One at most. */
  marked?: boolean;
}

export interface TimeDatum {
  label: string;
  value: number;
  /** Still being counted. Only the last can be. */
  isUnfinished?: boolean;
}

/** An axis from zero to zero has no scale, so an all-zero chart gets one of 1. */
export function atLeastOne(max: number): number {
  return Math.max(1, max);
}

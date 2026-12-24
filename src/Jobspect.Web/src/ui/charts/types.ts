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

export interface TimeDatum {
  label: string;
  value: number;
}

/** An axis from zero to zero has no scale, so an all-zero chart gets one of 1. */
export function atLeastOne(max: number): number {
  return Math.max(1, max);
}

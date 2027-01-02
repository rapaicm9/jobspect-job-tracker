export const NOT_RECORDED = "Not recorded";

/** Sources are free text, so there is no bound on how many there are. */
export const SHOWN_SLICES = 8;

export interface SliceResponse {
  value: string | null;
  count: number;
  responded: number;
}

export interface Slice {
  label: string;
  count: number;
  /** How many of them heard back, a rejection being an answer. */
  replied: number;
  /** False for the applications that left the field empty. */
  recorded: boolean;
}

export interface Breakdown {
  all: Slice[];
  /** What the chart draws: the largest, and "Not recorded" whatever its size. */
  shown: Slice[];
  hidden: number;
}

export function toBreakdown(slices: SliceResponse[]): Breakdown {
  const all = slices
    .map(({ value, count, responded }) => ({
      label: value ?? NOT_RECORDED,
      count,
      replied: responded,
      recorded: value !== null,
    }))
    // Last whatever its size: it is what is left over rather than a category
    // competing with the others for a place.
    .toSorted((a, b) => Number(b.recorded) - Number(a.recorded) || b.count - a.count);

  const recorded = all.filter((slice) => slice.recorded);

  return {
    all,
    shown: [...recorded.slice(0, SHOWN_SLICES), ...all.filter((slice) => !slice.recorded)],
    hidden: Math.max(0, recorded.length - SHOWN_SLICES),
  };
}

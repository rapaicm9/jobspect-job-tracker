const LONGEST_LABEL = 16;

function shorten(label: string): string {
  return label.length > LONGEST_LABEL ? `${label.slice(0, LONGEST_LABEL - 1)}…` : label;
}

/** What an axis keyed by id prints. Two bars can share a label. */
export function labelOf(data: { id: string; label: string }[]): (id: string) => string {
  return (id) => shorten(data.find((datum) => datum.id === id)?.label ?? "");
}

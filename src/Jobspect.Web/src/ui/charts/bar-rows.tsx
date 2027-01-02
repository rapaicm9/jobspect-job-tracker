import { cn } from "@/lib/utils";

import { Bars } from "./charts";
import type { BarDatum } from "./types";

export interface BarRow extends BarDatum {
  name: React.ReactNode;
  /** What the whole bar comes to. */
  value: React.ReactNode;
}

export interface BarRowsProps {
  rows: BarRow[];
  max?: number;
  tall?: boolean;
}

/**
 * A bar chart whose names and figures are text, and only its bars a drawing.
 *
 * So they are there before the drawing is, grow with the text around them, take the
 * colours of a high contrast theme, and can be links. Where there is no room for bars
 * beside them, each bar goes under its own name across the whole width.
 */
export function BarRows({ rows, max, tall = false }: BarRowsProps) {
  return (
    <div className="@container">
      <div data-bar-rows className="relative grid @sm:grid-cols-[auto_1fr] @sm:gap-x-3">
        <dl className="grid text-sm @sm:grid-cols-[auto_auto] @sm:gap-x-3">
          {rows.map(({ id, name, value }) => (
            <div
              key={id}
              data-row
              className={cn(
                "flex flex-wrap items-center justify-between gap-x-3 pt-2.5 pb-4.5 @sm:col-span-full @sm:grid @sm:grid-cols-subgrid @sm:items-center @sm:py-0",
                tall ? "@sm:min-h-10" : "@sm:min-h-8",
              )}
            >
              <dt className="min-w-0 wrap-anywhere text-foreground @sm:line-clamp-2 @sm:max-w-48">
                {name}
              </dt>
              <dd className="shrink-0 text-foreground tabular-nums @sm:text-right">{value}</dd>
            </div>
          ))}
        </dl>

        {/* Hidden, because the text beside it says all of it. */}
        <div
          data-bars
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 @sm:relative"
        >
          <div className="absolute inset-0">
            <Bars data={rows} max={max} tall={tall} />
          </div>
        </div>
      </div>
    </div>
  );
}

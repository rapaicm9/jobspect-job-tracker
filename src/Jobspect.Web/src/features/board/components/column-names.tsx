import { cn } from "@/lib/utils";
import { StageMark } from "@/ui/stage-mark";

import type { BoardColumn } from "../board";

import { BOARD_OUTSET, COLUMN_WIDTH } from "./board-layout";
import { QUIET_IN_TARGET } from "./drop-target";

export interface ColumnNamesProps {
  columns: BoardColumn[];
  /** Scrolled by the board, so that each name stays over its own column. */
  ref: React.Ref<HTMLDivElement>;
}

/**
 * The column names where the board scrolls sideways, held at the top of the screen.
 *
 * A heading cannot stay put from inside a box that scrolls on the other axis: it
 * sticks to that box, which never moves up or down. So below `lg` the names are
 * drawn once more out here, and the headings in the columns are left for a screen
 * reader, which is why this copy is hidden from it. A phone has `StageLinks` instead.
 */
export function ColumnNames({ columns, ref }: ColumnNamesProps) {
  return (
    <div
      ref={ref}
      aria-hidden="true"
      // Named for the reason the headings are. See `BoardColumn`.
      className={cn(
        "sticky top-0 z-10 flex gap-4 overflow-hidden bg-background pt-3 [view-transition-class:pinned] [view-transition-name:column-names] max-sm:pointer-coarse:hidden lg:hidden",
        BOARD_OUTSET,
      )}
    >
      {columns.map((column) => (
        // The column's own width and inset, so that the two line up.
        <div key={column.stage} className={cn("border-x border-transparent px-1", COLUMN_WIDTH)}>
          <div className="flex items-baseline justify-between gap-2 border-b border-border pb-2">
            {/* Held at the left edge too, for as long as any of its column shows. */}
            <span className="sticky left-0 text-base font-semibold tracking-tight text-foreground">
              <StageMark stage={column.stage} className="mr-2" />
              {column.stage}
            </span>
            <ColumnCount column={column} />
          </div>
        </div>
      ))}

      <div className="w-24 shrink-0 border-x border-transparent px-1 pointer-coarse:hidden">
        <div className="border-b border-border pb-2 text-center text-base font-semibold tracking-tight text-muted-foreground">
          Close out
        </div>
      </div>
    </div>
  );
}

/**
 * How many cards a column is showing, with a plus when the stage holds more.
 *
 * Never the stage's total, which the API does not return.
 */
export function ColumnCount({ column }: { column: BoardColumn }) {
  if (column.kind !== "loaded") return null;

  return (
    <span className={cn("text-xs tabular-nums", QUIET_IN_TARGET)}>
      {column.cards.length}
      {column.truncated && "+"}
    </span>
  );
}

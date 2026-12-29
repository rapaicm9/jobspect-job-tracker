import { cn } from "@/lib/utils";
import { StageMark } from "@/ui/stage-mark";

import type { BoardColumn } from "../board";

import { ColumnCount } from "./column-names";

export interface StageLinksProps {
  columns: BoardColumn[];
  /** Which column the board is scrolled to. */
  current: number;
  onPick: (index: number) => void;
}

/**
 * All four stages at once, on a phone, where the board has room for one of them.
 *
 * In place of the names above the columns, which there could only say what was
 * already on the screen. Those stay for a mouse however narrow the window is: they
 * are what a card is being carried to, and a finger carries nothing.
 */
export function StageLinks({ columns, current, onPick }: StageLinksProps) {
  return (
    <nav
      aria-label="Stages"
      // Named for the reason the headings are. See `BoardColumn`.
      className="sticky top-0 z-10 hidden border-b border-border bg-background [view-transition-class:pinned] [view-transition-name:stage-links] max-sm:pointer-coarse:block"
    >
      <ul className="grid grid-cols-4">
        {columns.map((column, index) => (
          <li key={column.stage}>
            <button
              type="button"
              aria-current={index === current ? "true" : undefined}
              onClick={() => {
                onPick(index);
              }}
              className={cn(
                "flex min-h-12 w-full flex-col items-center justify-center border-b-2 text-xs font-medium outline-none focus-visible:ring-3 focus-visible:ring-focus-ring focus-visible:ring-inset",
                index === current
                  ? "border-foreground text-foreground"
                  : "border-transparent text-muted-foreground",
              )}
            >
              {column.stage}
              <span className="flex items-center gap-1.5">
                <StageMark stage={column.stage} />
                <ColumnCount column={column} />
              </span>
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
}

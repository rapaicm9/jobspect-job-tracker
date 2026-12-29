import { ACTIVE_STAGES } from "@/lib/enums";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/ui/skeleton";

import { BOARD_GRID, BOARD_OUTSET, COLUMN_WIDTH } from "./board-layout";

/**
 * The board before its cards are known, in the board's own shape: the same grid, the
 * same track after Offer, and each line the height of what will be in its place.
 *
 * Nothing in here may be a Client Component. See the route's `loading.tsx`.
 */
export function BoardSkeleton() {
  return (
    <div data-wide className="flex flex-1 flex-col gap-6 max-sm:gap-4">
      <div className="flex flex-wrap items-start justify-between gap-4 max-sm:items-center max-sm:gap-y-2">
        <div className="min-w-0 flex-1 space-y-2 max-sm:contents">
          <Skeleton className="h-8 w-20" />
          <Skeleton className="h-5 w-96 max-w-full max-sm:hidden" />
        </div>
        <div className="flex gap-2">
          <Skeleton className="h-7 min-h-(--target-min) w-20 rounded-4xl" />
          <Skeleton className="h-7 min-h-(--target-min) w-32 max-[23.25rem]:w-16" />
        </div>
      </div>

      <div className="-mt-2 flex flex-1 flex-col max-lg:gap-2">
        {/* Where a phone has the four stages, and a narrow window the names. */}
        <div className="hidden h-12.25 border-b border-border max-sm:pointer-coarse:block" />
        <div
          className={cn(
            "flex gap-4 overflow-hidden pt-3 max-sm:pointer-coarse:hidden lg:hidden",
            BOARD_OUTSET,
          )}
        >
          {ACTIVE_STAGES.map((stage) => (
            <div key={stage} className={cn("px-1.25", COLUMN_WIDTH)}>
              <ColumnName />
            </div>
          ))}
        </div>

        <div className={cn(BOARD_GRID, BOARD_OUTSET, "max-lg:overflow-hidden")}>
          {ACTIVE_STAGES.map((stage) => (
            <div key={stage} className={cn("flex flex-col gap-3 p-1.25 lg:pt-3.25", COLUMN_WIDTH)}>
              <div className="max-lg:hidden">
                <ColumnName />
              </div>
              <div className="flex flex-col gap-1.5">
                <Skeleton className="h-20.5 rounded-lg" />
                <Skeleton className="h-20.5 rounded-lg" />
                <Skeleton className="h-20.5 rounded-lg" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function ColumnName() {
  return (
    <div className="border-b border-border pb-2">
      <div className="flex h-6 items-center">
        <Skeleton className="h-4 w-24" />
      </div>
    </div>
  );
}

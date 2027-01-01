import { ACTIVE_STAGES } from "@/lib/enums";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/ui/skeleton";

import {
  COMING_UP_HEADING,
  COMING_UP_HEIGHT,
  HEADING_ROW,
  LANE_INSET,
  LIST_ROW,
  PAGE,
  PAGE_ACTION,
  PAGE_BESIDE_TITLE,
  PAGE_HEADER,
  PAGE_TITLE,
  SEARCH_WIDTH,
} from "./list-layout";

/** Enough to fill the screen, so that nothing under them moves up. */
const ROWS = 12;

/**
 * The list before its rows are known, in the list's own shape: the same grid, and each
 * line the height of what will be in its place.
 *
 * Nothing in here may be a Client Component. See the route's `loading.tsx`.
 */
export function ApplicationsSkeleton() {
  return (
    <div data-wide className={PAGE}>
      <p role="status" className="sr-only">
        Loading applications…
      </p>

      <div className={PAGE_HEADER}>
        <div className={PAGE_TITLE}>
          <Skeleton className="h-8 w-40" />
        </div>
        <div className={PAGE_ACTION}>
          <Skeleton className="h-7 min-h-(--target-min) w-32 max-[23.25rem]:w-16" />
        </div>
      </div>

      <div className={PAGE_BESIDE_TITLE}>
        <div className={COMING_UP_HEADING}>
          <Skeleton className="h-4 w-22" />
        </div>
        <Skeleton className={COMING_UP_HEIGHT} />
      </div>

      <div>
        <div className="flex flex-wrap gap-2">
          <Skeleton className={cn("h-8 min-h-(--target-min)", SEARCH_WIDTH)} />
          <Skeleton className="h-8 min-h-(--target-min) w-44 max-sm:hidden" />
        </div>

        <div className={cn("mt-2", LANE_INSET)}>
          <div className={cn(LIST_ROW, HEADING_ROW)}>
            <Skeleton className="h-4 w-10 max-lg:hidden" />
            <div className="grid grid-cols-4 max-lg:col-span-full">
              {ACTIVE_STAGES.map((stage) => (
                <div key={stage} className="pl-(--lane-inset)">
                  <Skeleton className="h-4 w-14" />
                </div>
              ))}
            </div>
          </div>

          {Array.from({ length: ROWS }, (_, index) => (
            <div
              key={index}
              data-skeleton-row
              className="flex h-21.75 flex-col justify-center gap-1.5 border-b border-border lg:h-11.25"
            >
              <Skeleton className="h-4 w-48" />
              <Skeleton className="h-3 w-28" />
              <Skeleton className="h-4 w-20 rounded-4xl lg:hidden" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

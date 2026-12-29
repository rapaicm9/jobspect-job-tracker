import { cn } from "@/lib/utils";

/**
 * How a place to drop a card looks: nothing until one is lifted, outlined while it
 * could land here, and filled while it would.
 *
 * All of them at once rather than the one under the pointer, because the question
 * at the moment of lifting is where it can go. The border is always there and only
 * changes colour, so that none of this moves anything.
 *
 * The ground is a solid colour at every step, never a tint over the page. The
 * column's heading takes it from here to hide the cards that scroll beneath it.
 */
export function dropTargetClass(accepts: boolean, isDropTarget: boolean): string {
  return cn(
    // Forced colours draws a transparent border like any other, which would leave
    // every column looking like somewhere to drop things.
    "rounded-lg border border-dashed border-transparent bg-background transition-colors forced-colors:border-[Canvas]",
    accepts && "border-border-strong forced-colors:border-[CanvasText]",
    isDropTarget &&
      "border-solid border-muted-foreground bg-[color-mix(in_oklab,var(--accent)_40%,var(--background))]",
  );
}

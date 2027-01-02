import Link from "next/link";

import { cn } from "@/lib/utils";

/**
 * A figure that opens the applications it counted. Underlined, because on a screen
 * of figures nothing else would say that these ones can be pressed.
 */
export function FigureLink({ className, ...props }: React.ComponentProps<typeof Link>) {
  return (
    <Link
      className={cn(
        "inline-flex min-h-(--target-min) items-center gap-1.5 rounded-sm whitespace-nowrap underline decoration-border-strong underline-offset-4 outline-none hover:decoration-foreground focus-visible:ring-3 focus-visible:ring-focus-ring pointer-coarse:min-w-11",
        className,
      )}
      {...props}
    />
  );
}

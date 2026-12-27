import { cn } from "@/lib/utils";

/**
 * The platform's own select, for a toolbar.
 *
 * Bounded, because a select is as wide as its longest option and these list
 * things people name.
 */
export function NativeSelect({ className, ...props }: React.ComponentProps<"select">) {
  return (
    <select
      className={cn(
        "max-w-64 min-w-0 truncate",
        "h-(--control-height-md) min-h-(--target-min) rounded-lg border border-input bg-background px-2 text-sm text-foreground",
        "outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-focus-ring",
        "aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 aria-invalid:focus-visible:ring-destructive dark:aria-invalid:ring-destructive/40",
        "disabled:cursor-not-allowed disabled:opacity-50",
        className,
      )}
      {...props}
    />
  );
}

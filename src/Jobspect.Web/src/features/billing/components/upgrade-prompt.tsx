import Link from "next/link";

import type { Entitlement } from "@/lib/enums";
import { cn } from "@/lib/utils";

import { CAPABILITIES } from "../capabilities";

export interface UpgradePromptProps {
  /** Which capability was out of reach. The prompt always names it. */
  entitlement: Entitlement;
  /** Says it in the screen's own words, where the default is too broad. */
  children?: React.ReactNode;
  className?: string;
}

/**
 * What stands where a paid control would be.
 *
 * A convenience, never the gate: the API re-checks every one of these, and the
 * same prompt is what its refusal renders as when the two disagree.
 */
export function UpgradePrompt({ entitlement, children, className }: UpgradePromptProps) {
  return (
    <p className={cn("text-sm text-muted-foreground", className)}>
      {children ?? CAPABILITIES[entitlement].sentence}{" "}
      <Link
        href="/settings/plan"
        className="rounded-sm text-foreground underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-focus-ring pointer-coarse:inline-flex pointer-coarse:min-h-(--target-min) pointer-coarse:items-center"
      >
        See what Pro includes
      </Link>
    </p>
  );
}

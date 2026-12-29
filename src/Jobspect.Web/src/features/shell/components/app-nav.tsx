"use client";

// A Client Component for one reason: the current destination has to be marked,
// `usePathname` is a client hook, and a layout does not re-render on navigation
// - so a server-rendered nav would keep whichever item was current when the
// shell first rendered.

import Link from "next/link";
import { usePathname } from "next/navigation";

import { useScopedHref } from "@/features/campaigns";
import { UnreadBadge } from "@/features/reminders";
import { cn } from "@/lib/utils";

import { NAV_ITEMS } from "../nav-items";

function isCurrent(pathname: string, href: string): boolean {
  // Prefix match so a detail screen keeps its section marked: /applications/{id}
  // is still Applications. The trailing slash stops /analytics matching a future
  // /analytics-something.
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function AppNav() {
  const pathname = usePathname();
  const scopedHref = useScopedHref();

  return (
    // One list in two places. On a phone it is a bar along the bottom, where all
    // five fit and none is off the edge; it stays here in the document, so the
    // order a keyboard or a screen reader meets it in does not change.
    <nav
      aria-label="Primary"
      className={cn(
        "min-w-0",
        "max-sm:fixed max-sm:inset-x-0 max-sm:bottom-0 max-sm:z-40 max-sm:border-t max-sm:border-border max-sm:bg-background",
        // Above a card on its way to another column, which is otherwise painted over it.
        "[view-transition-class:pinned] max-sm:[view-transition-name:primary-nav]",
        // Clear of the strip a phone keeps for its own gesture.
        "max-sm:pb-[env(safe-area-inset-bottom)]",
      )}
    >
      <ul className="flex items-center gap-1 max-sm:gap-0 max-sm:px-1 sm:overflow-x-auto">
        {NAV_ITEMS.map(({ href, label, icon: Icon, unread }) => {
          const current = isCurrent(pathname, href);

          return (
            <li key={href} className="max-sm:flex-auto">
              <Link
                // Scoped, while `current` above stays a question about the bare
                // path: a campaign in that comparison would unmark every screen
                // it applies to.
                href={scopedHref(href)}
                // The accessible statement of what the styling says. Without it
                // the current item is a colour, which is not available to a
                // screen reader and not reliable for anyone.
                aria-current={current ? "page" : undefined}
                className={cn(
                  "flex items-center gap-2 rounded-lg px-3 text-sm font-medium whitespace-nowrap transition-colors",
                  "h-(--control-height-md) min-h-(--target-min)",
                  "max-sm:relative max-sm:h-(--bottom-bar-height) max-sm:flex-col max-sm:justify-center max-sm:gap-1 max-sm:px-1 max-sm:text-[0.6875rem]",
                  "outline-none focus-visible:ring-3 focus-visible:ring-focus-ring",
                  current
                    ? "bg-secondary text-secondary-foreground max-sm:bg-transparent max-sm:text-primary"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                <Icon aria-hidden className="size-4 max-sm:size-5" />
                {label}
                {unread && (
                  <span className="contents max-sm:absolute max-sm:top-1 max-sm:left-1/2 max-sm:block">
                    <UnreadBadge />
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

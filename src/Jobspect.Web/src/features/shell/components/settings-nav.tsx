"use client";

// For `usePathname`, like the primary nav: a layout does not re-render on
// navigation, so the server cannot say which section is current.

import Link from "next/link";
import { usePathname } from "next/navigation";

import { cn } from "@/lib/utils";

const SECTIONS = [
  { href: "/settings", label: "Account" },
  { href: "/settings/plan", label: "Plan" },
  { href: "/settings/custom-fields", label: "Custom fields" },
  { href: "/settings/campaigns", label: "Campaigns" },
  { href: "/settings/follow-ups", label: "Follow-ups" },
];

export function SettingsNav() {
  const pathname = usePathname();

  return (
    <nav aria-label="Settings" className="min-w-0 border-b border-border">
      {/* Wraps where the primary nav scrolls: these are the page's own contents,
          and one off the edge of a phone is one nobody finds. */}
      <ul className="flex flex-wrap items-center gap-x-1">
        {SECTIONS.map(({ href, label }) => {
          // Exact, because Account's path is the prefix of every other.
          const current = pathname === href;

          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={current ? "page" : undefined}
                className={cn(
                  "flex items-center border-b-2 px-3 text-sm font-medium whitespace-nowrap transition-colors",
                  "h-(--control-height-md) min-h-(--target-min)",
                  "outline-none focus-visible:ring-3 focus-visible:ring-focus-ring focus-visible:ring-inset",
                  current
                    ? "border-foreground text-foreground"
                    : "border-transparent text-muted-foreground hover:text-foreground",
                )}
              >
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

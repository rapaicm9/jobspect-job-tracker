import Link from "next/link";

import { BrandMark } from "@/ui/brand-mark";

/**
 * The top of every page outside the application, which stays there while the
 * page scrolls so that the way in is never far.
 */
export function SiteHeader({ children }: { children?: React.ReactNode }) {
  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background">
      <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-3 px-6 py-3">
        <Link
          href="/"
          className="flex min-h-(--target-min) min-w-(--target-min) items-center gap-2 rounded-sm text-base font-semibold tracking-tight text-foreground outline-none focus-visible:ring-3 focus-visible:ring-focus-ring"
        >
          <BrandMark className="size-5 text-primary" />
          {/* The narrowest phones have room for the mark or the buttons' words. */}
          <span className="max-[22rem]:sr-only">Jobspect</span>
        </Link>
        {children}
      </div>
    </header>
  );
}

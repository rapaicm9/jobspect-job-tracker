"use client";

// A Client Component for the same reason the nav beside it is one: it has to
// know the campaign being read through, that lives in the URL, and a layout
// never receives searchParams.

import Link from "next/link";

import { useScopedHref } from "@/features/campaigns";
import { BrandMark } from "@/ui/brand-mark";

/** The wordmark, and the way back to the list from anywhere. */
export function BrandLink() {
  const scopedHref = useScopedHref();

  return (
    <Link
      href={scopedHref("/applications")}
      className="flex min-h-(--target-min) items-center gap-2 rounded-sm text-base font-semibold tracking-tight text-foreground outline-none focus-visible:ring-3 focus-visible:ring-focus-ring"
    >
      <BrandMark className="size-5 text-primary" />
      {/* The mark alone on the narrowest phones, where the word is what would send
          the controls beside it to a second line. */}
      <span className="max-[22rem]:sr-only">Jobspect</span>
    </Link>
  );
}

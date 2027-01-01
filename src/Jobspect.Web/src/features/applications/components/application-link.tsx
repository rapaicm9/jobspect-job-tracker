"use client";

// A client component for two reasons. The campaign scope lives in the URL, and a
// `<Link>` drops every parameter its href does not state: reading it through nuqs
// rather than `useSearchParams` also keeps the href current the moment the switcher
// fires, rather than when its navigation commits. And the page behind it is fetched
// ahead only once somebody looks like opening it.

import Link from "next/link";

import { useScopedHref } from "@/features/campaigns";
import { usePrefetchOnIntent } from "@/lib/use-prefetch-on-intent";

export interface ApplicationLinkProps extends Omit<
  React.ComponentProps<typeof Link>,
  "href" | "prefetch" | "onMouseEnter" | "onMouseLeave" | "onTouchStart"
> {
  id: string;
}

export function ApplicationLink({ id, children, ...props }: ApplicationLinkProps) {
  const scoped = useScopedHref();
  const intent = usePrefetchOnIntent();

  return (
    <Link href={scoped(`/applications/${id}`)} {...intent} {...props}>
      {children}
    </Link>
  );
}

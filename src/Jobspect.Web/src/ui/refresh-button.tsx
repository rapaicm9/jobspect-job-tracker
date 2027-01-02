"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { handFocusOn } from "@/lib/hand-focus-on";
import { Button } from "@/ui/button";

/**
 * The heading over what came back, which says what it is to whoever hears it. Found by
 * its words, because what came back may be another element than what was pressed.
 */
function headingNamed(title: string | null): HTMLElement | null {
  const headings = [...document.querySelectorAll<HTMLElement>("main :is(h1, h2, h3)")];
  const heading = headings.find(({ textContent }) => textContent === title) ?? headings[0] ?? null;
  // Somewhere to land, and not a stop on the way through the page.
  if (heading !== null) heading.tabIndex = -1;

  return heading;
}

/**
 * Reads this page's data again without reloading it, so a form somebody is part
 * way through elsewhere on the screen keeps what they typed.
 *
 * It goes away when that works, and hands focus to the heading of what came back
 * unless `ref` has somewhere better. When it does not, it says so: on the screen
 * nothing has changed.
 */
export function RefreshButton({ ref }: { ref?: React.Ref<HTMLButtonElement> }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [hasTried, setHasTried] = useState(false);
  /** Of what it was in when it was pressed. It is off the page by the time that is asked. */
  const [title, setTitle] = useState<string | null>(null);

  return (
    <>
      <Button
        ref={ref ?? handFocusOn(() => headingNamed(title))}
        type="button"
        variant="outline"
        size="sm"
        disabled={isPending}
        focusableWhenDisabled
        onClick={(event) => {
          const region = event.currentTarget.closest("section");
          setTitle(region?.querySelector("h1, h2, h3")?.textContent ?? null);
          setHasTried(true);
          startTransition(() => {
            router.refresh();
          });
        }}
      >
        {isPending ? "Trying…" : "Try again"}
      </Button>
      <span role="status" className="sr-only">
        {hasTried && !isPending ? "Still could not be loaded." : ""}
      </span>
    </>
  );
}

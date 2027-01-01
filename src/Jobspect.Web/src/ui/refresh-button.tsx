"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";

import { Button } from "@/ui/button";

/**
 * Reads this page's data again without reloading it, so a form somebody is part
 * way through elsewhere on the screen keeps what they typed.
 */
export function RefreshButton({ ref }: { ref?: React.Ref<HTMLButtonElement> }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  return (
    <Button
      ref={ref}
      type="button"
      variant="outline"
      size="sm"
      disabled={isPending}
      focusableWhenDisabled
      onClick={() => {
        startTransition(() => {
          router.refresh();
        });
      }}
    >
      {isPending ? "Trying…" : "Try again"}
    </Button>
  );
}

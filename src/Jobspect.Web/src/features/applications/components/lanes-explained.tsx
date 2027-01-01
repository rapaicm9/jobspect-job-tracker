"use client";

// Client-owned because it can be sent away.

import { useTransition } from "react";

import { handFocusOn } from "@/lib/hand-focus-on";
import { Button } from "@/ui/button";

import { setViewPreferences } from "../actions/set-view-preferences";

export interface LanesExplainedProps {
  /** Where focus goes when this does. */
  returnFocus: () => HTMLElement | null;
}

/**
 * What the lines mean, until somebody says they have read it.
 *
 * Under the list and not over it. Over it, the rows would be lower than the loading
 * screen has them, and would jump every time the page opened until this had gone.
 */
export function LanesExplained({ returnFocus }: LanesExplainedProps) {
  const [isSaving, startSaving] = useTransition();

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-3 text-sm text-muted-foreground">
      <p className="text-pretty">
        Each line stops where the application did, and a grey one is closed. Press a stage to see
        everything that stopped there.
      </p>
      <Button
        ref={handFocusOn(returnFocus)}
        type="button"
        variant="outline"
        size="sm"
        className="text-foreground"
        disabled={isSaving}
        focusableWhenDisabled
        onClick={() => {
          const read = new FormData();
          read.set("lanes", "explained");
          startSaving(() => setViewPreferences(read));
        }}
      >
        Got it
      </Button>
    </div>
  );
}

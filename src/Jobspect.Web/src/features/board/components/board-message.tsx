"use client";

// Client-owned because it answers a gesture, goes away on a timer, and listens
// for a key.

import { CircleAlert, X } from "lucide-react";
import { useEffect, useState } from "react";

import { shortcutHint } from "@/lib/shortcut";
import { cn } from "@/lib/utils";
import { Button } from "@/ui/button";

/** Long enough to read a sentence and reach for the button in it. */
const STAYS_FOR_MS = 10_000;

export interface MessageAction {
  kind: "undo" | "retry";
  run: () => void;
}

export interface Message {
  /** Whether the move happened. A refusal stays until it is answered. */
  kind: "moved" | "refused";
  text: string;
  action: MessageAction | null;
  /** While that action is being carried out. The message waits for the answer. */
  answering: boolean;
}

export interface BoardMessageProps {
  message: Message | null;
  onDismiss: () => void;
}

const LABELS = {
  undo: { rest: "Undo", busy: "Undoing…" },
  retry: { rest: "Try again", busy: "Trying…" },
} as const;

/**
 * What the last move did, fixed to the screen rather than to the board.
 *
 * A column runs longer than the screen, so a card dropped from low in one lands
 * out of sight and a notice above the columns is out of sight too. Either way the
 * card was simply gone.
 *
 * Both live regions are always mounted, empty or not: one added to the page at the
 * moment it has something to say is one a screen reader has not been watching.
 */
export function BoardMessage({ message, onDismiss }: BoardMessageProps) {
  const [held, setHeld] = useState(false);
  const action = message?.action ?? null;
  const busy = message?.answering ?? false;
  const leaves = message?.kind === "moved" && !held && !busy;

  useEffect(() => {
    if (!leaves) return;

    const timer = setTimeout(onDismiss, STAYS_FOR_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [leaves, message, onDismiss]);

  // The button is a long way from the card for anyone on a keyboard, and gone
  // before they could tab to it.
  const undo = action?.kind === "undo" && !busy ? action.run : null;
  useEffect(() => {
    if (undo === null) return;

    function onKeyDown(event: KeyboardEvent) {
      if (!(event.metaKey || event.ctrlKey) || event.shiftKey) return;
      if (event.key.toLowerCase() !== "z") return;
      // A field has an undo of its own, and it is the one being asked for.
      if (event.target instanceof Element && event.target.closest("input, textarea")) return;

      event.preventDefault();
      undo?.();
    }

    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [undo]);

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-6 z-40 flex justify-center px-6 max-sm:bottom-[calc(var(--bottom-bar-height)+env(safe-area-inset-bottom)+0.75rem)]">
      <div
        className={cn(
          message !== null &&
            "pointer-events-auto flex max-w-xl items-center gap-3 rounded-lg border border-border-strong bg-popover py-2 pr-2 pl-3 text-sm text-popover-foreground shadow-lg [view-transition-class:pinned] [view-transition-name:board-message] duration-(--duration-overlay) animate-in fade-in-0 slide-in-from-bottom-2",
        )}
        onPointerEnter={() => {
          setHeld(true);
        }}
        onPointerLeave={() => {
          setHeld(false);
        }}
        onFocus={() => {
          setHeld(true);
        }}
        onBlur={() => {
          setHeld(false);
        }}
      >
        {message?.kind === "refused" && (
          <CircleAlert aria-hidden="true" className="size-4 shrink-0 text-destructive" />
        )}

        <div>
          <p id="board-outcome" role="status">
            {message?.kind === "moved" && (
              <>
                {message.text}
                {action?.kind === "undo" && (
                  <span className="sr-only"> {shortcutHint("Z")} to undo.</span>
                )}
              </>
            )}
          </p>
          <p role="alert">{message?.kind === "refused" && message.text}</p>
        </div>

        {message !== null && (
          <div className="ml-auto flex shrink-0 items-center gap-1">
            {action !== null && (
              <Button
                key={action.kind}
                type="button"
                variant="outline"
                size="sm"
                disabled={busy}
                focusableWhenDisabled
                onClick={action.run}
              >
                {busy ? LABELS[action.kind].busy : LABELS[action.kind].rest}
                {action.kind === "undo" && !busy && (
                  <kbd
                    aria-hidden="true"
                    className="font-sans text-xs font-normal pointer-coarse:hidden"
                  >
                    {shortcutHint("Z")}
                  </kbd>
                )}
              </Button>
            )}
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="Dismiss"
              onClick={onDismiss}
            >
              <X />
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

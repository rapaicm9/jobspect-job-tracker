"use client";

// Client-owned because it answers a gesture, goes away on a timer, and listens
// for a key.

import { CircleAlert, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

import { handFocusOn } from "@/lib/hand-focus-on";
import { shortcutHint } from "@/lib/shortcut";
import { cn } from "@/lib/utils";
import { Button, buttonVariants } from "@/ui/button";

/** Long enough to read a sentence and reach for the button in it. */
const STAYS_FOR_MS = 10_000;

export interface MessageAction {
  kind: "undo" | "retry";
  run: () => void;
}

export interface Message {
  /** Whether it happened. A refusal stays until it is answered. */
  kind: "done" | "refused";
  text: string;
  action: MessageAction | null;
  /** Somewhere to go to finish what was done. */
  next?: { label: string; href: string } | null;
  /** While that action is being carried out. The message waits for the answer. */
  answering: boolean;
}

export interface MoveMessageProps {
  message: Message | null;
  onDismiss: () => void;
  /** Where focus goes when the button that had it has been answered or sent away. */
  returnFocus?: () => HTMLElement | null;
  /** Over something else that is fixed where this would be. */
  isRaised?: boolean;
}

const LABELS = {
  undo: { rest: "Undo", busy: "Undoing…" },
  retry: { rest: "Try again", busy: "Trying…" },
} as const;

/**
 * What the last move or delete did, fixed to the screen rather than to what it was made on.
 *
 * A board's column and a list both run longer than the screen, so a notice above
 * either is out of sight of whoever is working low in it, and so may be the card.
 *
 * Both live regions are always mounted, empty or not: one added to the page at the
 * moment it has something to say is one a screen reader has not been watching. They say
 * that they are live as well as having the role, because that is what keeps an open
 * dialog from hiding them along with the page behind it.
 */
export function MoveMessage({
  message,
  onDismiss,
  returnFocus,
  isRaised = false,
}: MoveMessageProps) {
  // Either is somebody on it, and it waits for them.
  const [isOver, setIsOver] = useState(false);
  const [hasFocus, setHasFocus] = useState(false);
  const action = message?.action ?? null;
  const next = message?.next ?? null;
  const busy = message?.answering ?? false;
  const leaves = message?.kind === "done" && !isOver && !hasFocus && !busy;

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

  const handBack = handFocusOn(() => {
    // A button that goes with focus on it never says that focus left.
    setHasFocus(false);

    return returnFocus?.();
  });

  return (
    <div
      className={cn(
        "pointer-events-none fixed inset-x-0 bottom-6 z-40 flex justify-center px-6 max-sm:bottom-[calc(var(--bottom-bar-height)+env(safe-area-inset-bottom)+0.75rem)]",
        isRaised &&
          "bottom-22 max-sm:bottom-[calc(var(--bottom-bar-height)+env(safe-area-inset-bottom)+5rem)] max-[23.25rem]:bottom-[calc(var(--bottom-bar-height)+env(safe-area-inset-bottom)+8.5rem)]",
      )}
    >
      <div
        className={cn(
          message !== null &&
            "pointer-events-auto flex max-w-xl items-center gap-3 rounded-lg border border-border-strong bg-popover py-2 pr-2 pl-3 text-sm text-popover-foreground shadow-lg [view-transition-class:pinned] [view-transition-name:move-message] duration-(--duration-overlay) animate-in fade-in-0 slide-in-from-bottom-2",
          // Two things to press leave a phone no room for the sentence beside them.
          next !== null && "max-sm:flex-wrap max-sm:pl-2",
          // And the smallest phones have none beside one.
          "max-[23.25rem]:flex-wrap",
        )}
        onPointerEnter={() => {
          setIsOver(true);
        }}
        onPointerLeave={() => {
          setIsOver(false);
        }}
        onFocus={() => {
          setHasFocus(true);
        }}
        onBlur={() => {
          setHasFocus(false);
        }}
      >
        {message?.kind === "refused" && (
          <CircleAlert aria-hidden="true" className="size-4 shrink-0 text-destructive" />
        )}

        {/* A role can be one long word, and the buttons have to stay on the screen. */}
        <div
          className={cn(
            "min-w-0 wrap-anywhere max-[23.25rem]:flex-1 max-[23.25rem]:basis-[calc(100%-2rem)]",
            next !== null && "max-sm:basis-full max-sm:px-1",
          )}
        >
          <p id="move-outcome" role="status" aria-live="polite">
            {message?.kind === "done" && (
              <>
                {message.text}
                {action?.kind === "undo" && (
                  // Not where there is no keyboard to press it on.
                  <span className="sr-only pointer-coarse:hidden">
                    {" "}
                    {shortcutHint("Z")} to undo.
                  </span>
                )}
              </>
            )}
          </p>
          <p role="alert" aria-live="assertive">
            {message?.kind === "refused" && message.text}
          </p>
        </div>

        {message !== null && (
          <div className="ml-auto flex shrink-0 items-center gap-1">
            {next !== null && !busy && (
              <Link href={next.href} className={buttonVariants({ variant: "outline", size: "sm" })}>
                {next.label}
              </Link>
            )}
            {action !== null && (
              <Button
                key={action.kind}
                ref={handBack}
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
              ref={handBack}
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

/// <reference types="react/canary" />

"use client";

// Client-owned because the card is the draggable. Still rendered on the server
// for the first paint - the data comes from the board's own read either way.
//
// `ViewTransition` is an experimental-channel React API, which this application
// is already on: Next opts the app directory into `react@experimental` whenever
// `taint` is set, and it has been since the access token was tainted. The types
// come from a triple-slash reference rather than an import, which must precede
// every statement in the file - `import {} from "react/canary"` typechecks and
// then fails Turbopack, the same wall the taint API hit.

import { useDraggable } from "@dnd-kit/react";
import { ViewTransition } from "react";
import Link from "next/link";

import { formatDate } from "@/lib/dates";
import type { ActiveStage } from "@/lib/enums";
import { cn } from "@/lib/utils";

import type { BoardCard as Card } from "../board";

import { CardMenuButton, type CardMenuHandle } from "./card-menu";

export interface BoardCardProps {
  card: Card;
  href: string;
  /** The column this card is in, which is what a target checks against. */
  stage: ActiveStage;
  menu: CardMenuHandle;
}

/**
 * One application: a link from edge to edge, with a menu on top of it.
 *
 * The link is the role and only the role, so what a screen reader hears is the name
 * of the thing it opens. Its area is what covers the card.
 */
export function BoardCard({ card, href, stage, menu }: BoardCardProps) {
  // `type` is the whole of the client's move rule: a column accepts a set of
  // types, so a drop the pipeline would refuse is never a drop.
  const { ref } = useDraggable({ id: card.id, type: stage });
  const applied = formatDate(card.appliedDate);

  return (
    // Named so a move between columns animates rather than jumping. Every card
    // carries one, not just the one being moved: React pairs the element before
    // an update with the element after it *by name*, so a name that only appears
    // once the move has started has nothing to pair with and silently does
    // nothing. Naming all of them also settles the cards that close the gap
    // behind one that left.
    <ViewTransition name={`card-${card.id}`}>
      {/* dnd-kit lifts this element itself and moves it under the pointer, so
          whatever is said about a drag here is said about the card in hand. It gets
          the edge and the shadow of something off the page, because its fill is the
          fill of every card it passes over. Never dimmed: that would fade the one
          card being looked at.

          Denser than the rest of the product's cards, and deliberately: a column
          holding a real job search runs long enough that the padding is the
          difference between scanning it and scrolling it. */}
      <li
        ref={ref}
        className="relative rounded-lg border border-border bg-card p-2.5 data-dnd-dragging:border-border-strong data-dnd-dragging:shadow-lg"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-sm font-medium text-foreground">
              {/* The ring goes round the card, since the card is what opens. The
                  margins keep whatever the keyboard has reached clear of the column
                  names above and the message below. */}
              <Link
                href={href}
                className="scroll-mt-14 scroll-mb-24 underline-offset-4 outline-none after:absolute after:inset-0 after:rounded-lg hover:underline focus-visible:after:ring-3 focus-visible:after:ring-focus-ring"
              >
                {card.role}
              </Link>
            </p>

            {card.companyName !== null && (
              <p className="mt-0.5 text-xs text-muted-foreground">{card.companyName}</p>
            )}
          </div>

          <CardMenuButton card={card} stage={stage} menu={menu} />
        </div>

        <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          {applied !== null && (
            <span>
              Applied <time dateTime={card.appliedDate}>{applied}</time>
            </span>
          )}

          {card.deadline !== null && (
            // The words carry it and the colour carries nothing: near and overdue
            // are told apart by what the chip says, not by what shade it is.
            <span
              className={cn(
                "inline-flex h-5 items-center rounded-4xl bg-muted px-2 font-medium whitespace-nowrap",
                card.deadline.overdue ? "text-foreground" : "text-muted-foreground",
              )}
            >
              <time dateTime={card.deadline.date}>{card.deadline.label}</time>
            </span>
          )}
        </div>
      </li>
    </ViewTransition>
  );
}

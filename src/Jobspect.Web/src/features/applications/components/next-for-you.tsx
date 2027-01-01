"use client";

// Client-owned because where room is short the dates after the first are behind a button.

import { useId, useState } from "react";

import { cn } from "@/lib/utils";
import { Button, buttonVariants } from "@/ui/button";
import { Corners } from "@/ui/corners";
import { PanelNote } from "@/ui/panel";
import { RefreshButton } from "@/ui/refresh-button";

import type { ComingUp } from "../queries/list-coming-up";

import { ApplicationLink } from "./application-link";
import {
  COMING_UP_COLUMNS,
  COMING_UP_HEADING,
  COMING_UP_HEIGHT,
  PAGE_BESIDE_TITLE,
} from "./list-layout";

export interface NextForYouProps {
  comingUp: ComingUp;
  /** Whether the list could not be read either, and is already saying so. */
  isListUnread: boolean;
}

/**
 * What the user has to turn up to or answer, over the list: one to look at, and the two
 * after it more quietly.
 *
 * Always here and always as tall, whatever is in it. The list is under it, and would
 * otherwise move when the dates arrive or when the last of them is dealt with.
 *
 * On a phone, or a screen too short to have both, it is one line: the first date, what it
 * is for in a word or two, and the others for the asking. Any taller and the list it is
 * over would start below the screen.
 */
export function NextForYou({ comingUp, isListUnread }: NextForYouProps) {
  const headingId = useId();
  const listId = useId();
  const [isOpen, setIsOpen] = useState(false);

  const dates = comingUp.kind === "loaded" ? comingUp.dates : [];
  const others = dates.length - 1;

  return (
    <section aria-labelledby={headingId} className={cn("relative", PAGE_BESIDE_TITLE)}>
      <h2
        id={headingId}
        className={cn("text-sm font-medium text-muted-foreground", COMING_UP_HEADING)}
      >
        Next for you
      </h2>

      {others > 0 && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="absolute top-2 right-1.5 z-1 hidden text-muted-foreground tight:inline-flex pointer-coarse:top-0"
          aria-expanded={isOpen}
          aria-controls={listId}
          onClick={() => {
            setIsOpen(!isOpen);
          }}
        >
          {isOpen ? "Less" : `${String(others)} more`}
        </Button>
      )}

      {comingUp.kind === "failed" && (
        <div
          className={cn(
            "flex flex-wrap content-start items-center gap-3 tight:flex-nowrap",
            COMING_UP_HEIGHT,
          )}
        >
          <PanelNote>What is next for you could not be loaded.</PanelNote>
          {/* One notice when both are down has the button, and it is the list's. */}
          {!isListUnread && <RefreshButton />}
        </div>
      )}

      {comingUp.kind === "loaded" && dates.length === 0 && (
        <div className={cn("tight:flex tight:items-center", COMING_UP_HEIGHT)}>
          <PanelNote>
            Nothing due.
            <span className="tight:hidden"> Interviews and offer decisions will show here.</span>
          </PanelNote>
        </div>
      )}

      {dates.length > 0 && (
        <ol id={listId} className={cn("grid gap-x-6", COMING_UP_COLUMNS[dates.length])}>
          {dates.map(({ applicationId, dateTime, when, what, brief }, index) => {
            const isFirst = index === 0;

            return (
              <li
                key={`${applicationId}-${dateTime}`}
                className={cn(
                  "group relative flex items-center justify-between gap-4 tight:min-h-11 tight:px-3.5 tight:py-0",
                  isFirst
                    ? cn("px-4.5 py-3.5", COMING_UP_HEIGHT)
                    : "border-l border-border py-2.5 pl-6 tight:border-t tight:border-l-0",
                  isFirst && others > 0 && "tight:pr-20",
                  !isFirst && !isOpen && "tight:hidden",
                  // Clear of the brackets round the first of them.
                  index === 1 && "tight:mt-1.5 tight:border-t-0",
                )}
              >
                {isFirst && (
                  <Corners arm="size-3.5 tight:size-2.5" className="inset-0 text-primary" />
                )}

                <div className="min-w-0 tight:flex tight:items-baseline tight:gap-1.5">
                  <time
                    dateTime={dateTime}
                    className={cn(
                      "block shrink-0 text-foreground tabular-nums",
                      isFirst
                        ? "text-2xl font-semibold tracking-tight tight:text-sm tight:tracking-normal"
                        : "text-sm font-medium",
                    )}
                  >
                    {when}
                  </time>
                  <span aria-hidden="true" className="hidden text-muted-foreground tight:inline">
                    ·
                  </span>
                  <ApplicationLink
                    id={applicationId}
                    className={cn(
                      "text-sm wrap-anywhere underline-offset-4 outline-none after:absolute after:inset-0 after:rounded-lg hover:underline focus-visible:after:ring-3 focus-visible:after:ring-focus-ring tight:min-w-0 tight:truncate",
                      isFirst ? "text-foreground" : "text-muted-foreground",
                    )}
                  >
                    {/* All of it is on the application's own page. */}
                    <span className={cn("line-clamp-2 tight:hidden", isFirst && "xl:line-clamp-1")}>
                      {what}
                    </span>
                    <span className="hidden tight:inline">{brief}</span>
                  </ApplicationLink>
                </div>

                {/* Drawn and not another link: the whole of this is one already. */}
                {dates.length === 1 && (
                  <span
                    aria-hidden="true"
                    className={cn(
                      buttonVariants({ variant: "outline", size: "sm" }),
                      "group-hover:bg-muted dark:group-hover:bg-input/50 tight:hidden",
                    )}
                  >
                    Open application
                  </span>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}

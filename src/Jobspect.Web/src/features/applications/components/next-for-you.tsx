"use client";

// Client-owned because a phone keeps the dates after the first behind a button.

import { useId, useState } from "react";

import { cn } from "@/lib/utils";
import { Button, buttonVariants } from "@/ui/button";
import { Corners } from "@/ui/corners";
import { PanelNote } from "@/ui/panel";
import { RefreshButton } from "@/ui/refresh-button";

import type { ComingUp } from "../queries/list-coming-up";

import { ApplicationLink } from "./application-link";
import { COMING_UP_COLUMNS, COMING_UP_HEADING, COMING_UP_HEIGHT } from "./list-layout";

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
 */
export function NextForYou({ comingUp, isListUnread }: NextForYouProps) {
  const headingId = useId();
  const listId = useId();
  const [isOpen, setIsOpen] = useState(false);

  const dates = comingUp.kind === "loaded" ? comingUp.dates : [];
  const others = dates.length - 1;

  return (
    <section aria-labelledby={headingId}>
      <div className={COMING_UP_HEADING}>
        <h2 id={headingId} className="text-sm font-medium text-muted-foreground">
          Next for you
        </h2>
        {others > 0 && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            // Let out over the gaps either side, which are less than a finger needs.
            className="-my-3 -mr-2.5 text-muted-foreground md:hidden"
            aria-expanded={isOpen}
            aria-controls={listId}
            onClick={() => {
              setIsOpen(!isOpen);
            }}
          >
            {isOpen ? "Show less" : `${String(others)} more`}
          </Button>
        )}
      </div>

      {comingUp.kind === "failed" && (
        <div className={cn("flex flex-wrap content-start items-center gap-3", COMING_UP_HEIGHT)}>
          <PanelNote>What is next for you could not be loaded.</PanelNote>
          {/* One notice when both are down has the button, and it is the list's. */}
          {!isListUnread && <RefreshButton />}
        </div>
      )}

      {comingUp.kind === "loaded" && dates.length === 0 && (
        <div className={COMING_UP_HEIGHT}>
          <PanelNote>Nothing due. Interviews and offer decisions will show here.</PanelNote>
        </div>
      )}

      {dates.length > 0 && (
        <ol id={listId} className={cn("grid gap-x-6", COMING_UP_COLUMNS[dates.length])}>
          {dates.map(({ applicationId, dateTime, when, what }, index) => {
            const isFirst = index === 0;

            return (
              <li
                key={`${applicationId}-${dateTime}`}
                className={cn(
                  "group relative flex items-center justify-between gap-4",
                  isFirst
                    ? cn("px-4.5 py-3.5", COMING_UP_HEIGHT)
                    : "border-border py-2.5 max-md:mt-2 max-md:border-t md:border-l md:pl-6",
                  !isFirst && !isOpen && "max-md:hidden",
                )}
              >
                {isFirst && <Corners arm="size-3.5" className="inset-0 text-primary" />}

                <div className="min-w-0">
                  <time
                    dateTime={dateTime}
                    className={cn(
                      "block text-foreground tabular-nums",
                      isFirst
                        ? "text-xl font-semibold tracking-tight md:text-2xl"
                        : "text-sm font-medium",
                    )}
                  >
                    {when}
                  </time>
                  <ApplicationLink
                    id={applicationId}
                    className={cn(
                      "text-sm wrap-anywhere underline-offset-4 outline-none after:absolute after:inset-0 after:rounded-lg hover:underline focus-visible:after:ring-3 focus-visible:after:ring-focus-ring",
                      isFirst ? "text-foreground" : "text-muted-foreground",
                    )}
                  >
                    {/* All of it is on the application's own page. */}
                    <span className={cn("line-clamp-2", isFirst && "xl:line-clamp-1")}>{what}</span>
                  </ApplicationLink>
                </div>

                {/* Drawn and not another link: the whole of this is one already. */}
                {dates.length === 1 && (
                  <span
                    aria-hidden="true"
                    className={cn(
                      buttonVariants({ variant: "outline", size: "sm" }),
                      "group-hover:bg-muted max-md:hidden dark:group-hover:bg-input/50",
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

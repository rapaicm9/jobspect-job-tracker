import { cn } from "@/lib/utils";
import { Corners } from "@/ui/corners";
import { PanelUnavailable } from "@/ui/panel";

import type { ComingUp } from "../queries/list-coming-up";

import { ApplicationLink } from "./application-link";
import { COMING_UP } from "./list-layout";

/**
 * What the user has to turn up to or answer next, over the list: one to look at, and
 * the two after it more quietly.
 *
 * Not here at all when nothing is due. When it could not be read it says so, because an
 * empty space would say that nothing is.
 */
export function NextForYou({ comingUp }: { comingUp: ComingUp }) {
  if (comingUp.kind === "failed") return <PanelUnavailable subject="What is next for you" />;
  if (comingUp.dates.length === 0) return null;

  return (
    <section aria-label="Next for you">
      <ol className={COMING_UP}>
        {comingUp.dates.map(({ applicationId, dateTime, when, what }, index) => {
          const isFirst = index === 0;

          return (
            <li
              key={`${applicationId}-${dateTime}`}
              className={cn(
                "relative flex flex-col justify-center",
                isFirst
                  ? "px-4.5 py-3.5"
                  : "border-border py-2.5 max-md:mt-2 max-md:border-t md:border-l md:pl-6",
                // A phone has room for one more before the list has to start.
                index > 1 && "max-md:hidden",
              )}
            >
              {isFirst && <Corners arm="size-3.5" className="inset-0 text-primary" />}

              <time
                dateTime={dateTime}
                className={cn(
                  "text-foreground tabular-nums",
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
                  "text-sm text-pretty wrap-anywhere underline-offset-4 outline-none after:absolute after:inset-0 after:rounded-lg hover:underline focus-visible:after:ring-3 focus-visible:after:ring-focus-ring",
                  isFirst ? "text-foreground" : "text-muted-foreground",
                )}
              >
                {what}
              </ApplicationLink>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

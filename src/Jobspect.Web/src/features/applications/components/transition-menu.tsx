"use client";

// Client-owned for the reason the composer is: the idempotency key is minted
// where the intent forms, which is the moment the user picks a destination.
//
// Nothing here is bound into a Server Action. Both actions are called with an
// object from this handler, so there are no bound arguments - which is what §9
// asks for, since a closed-over value is encrypted with the action id and a
// bound one is not.

import { useQueryClient, type InfiniteData } from "@tanstack/react-query";
import { ChevronDown } from "lucide-react";
import { useRef, useState, useTransition } from "react";

import { keyForIntent, type Intent } from "@/lib/idempotency";
import { isTerminalStage, type Stage, type UnknownStage } from "@/lib/enums";
import { seconds } from "@/lib/rate-limit";
import { Alert, AlertDescription } from "@/ui/alert";
import { Button } from "@/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "@/ui/dropdown-menu";
import { MoveMenuItems } from "@/ui/move-menu";

import { advanceApplication } from "../actions/advance-application";
import { closeApplication } from "../actions/close-application";
import { activityQueryKey, type TimelinePage } from "../activity-reading";
import type { TransitionResult } from "../request-transition";

export interface TransitionMenuProps {
  applicationId: string;
  stage: Stage | UnknownStage;
  /** Computed on the server, where the stage lists live. */
  advanceTo: Stage[];
  closeAs: Stage[];
}

export function TransitionMenu({ applicationId, stage, advanceTo, closeAs }: TransitionMenuProps) {
  const queryClient = useQueryClient();
  const queryKey = activityQueryKey(applicationId);

  const [problem, setProblem] = useState<string | null>(null);
  const [isMoving, startMoving] = useTransition();

  // The key belongs to the destination, so picking Interview twice is one intent
  // and picking Offer instead is another. `keyForIntent` holds that rule.
  const intent = useRef<Intent | null>(null);

  const move = (targetStage: Stage, closing: boolean) => {
    intent.current = keyForIntent(intent.current, targetStage);
    const { key } = intent.current;

    setProblem(null);

    startMoving(async () => {
      const result: TransitionResult = closing
        ? await closeApplication({ applicationId, outcome: targetStage, idempotencyKey: key })
        : await advanceApplication({ applicationId, targetStage, idempotencyKey: key });

      switch (result.kind) {
        case "moved":
          intent.current = null;

          if (result.timeline === null) {
            // The move landed and its history did not come back with it. Nothing
            // is asked of the server here, and that is the point: a second
            // request issued now races the re-rendered page this response is
            // still delivering, which is the failure this whole change removes.
            // The panel sits one entry behind until the screen is read again, and
            // the move itself still shows in the half that is server-rendered.
            return;
          }

          // The walk restarts at the server's fresh first page rather than having
          // the new entry spliced into the one already loaded. Under keyset paging
          // a new head shifts every boundary, so replacing page one alone would
          // drop whatever used to sit at its tail. The timeline is newest-first,
          // so the move is at the top either way, and anything further down is a
          // "Load more" away.
          queryClient.setQueryData<InfiniteData<TimelinePage, string | null>>(queryKey, {
            pages: [result.timeline],
            pageParams: [null],
          });
          return;

        case "illegal":
          // The server's own sentence, which names both stages. The client's
          // model of the pipeline is a convenience; this is the truth, and it
          // says it better than a reconstruction would.
          setProblem(result.detail);
          return;

        case "unavailable":
          setProblem("The pipeline could not be reached just now. Try again in a moment.");
          return;

        case "in-flight":
          setProblem("This move is still being applied. Give it a moment.");
          return;

        case "rate-limited":
          // The one refusal where "try again" is the wrong advice, so it says how
          // long instead whenever the API named a figure.
          setProblem(
            result.retryAfterSeconds === null
              ? "Too many requests just now. Wait a moment before moving it again."
              : `Too many requests just now. Try again in ${seconds(result.retryAfterSeconds)}.`,
          );
          return;

        case "failed":
          setProblem("That move did not go through. Try again.");
      }
    });
  };

  const hasMoves = advanceTo.length > 0 || closeAs.length > 0;

  return (
    <div className="flex flex-col items-start gap-2 sm:items-end">
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button type="button" variant="outline" size="sm" disabled={isMoving || !hasMoves}>
              {isMoving ? "Updating…" : "Status"}
              <ChevronDown aria-hidden="true" className="size-4" />
            </Button>
          }
        />

        <DropdownMenuContent align="end" className="w-auto">
          <MoveMenuItems
            from={stage}
            advanceTo={advanceTo}
            closeAs={closeAs}
            onMove={(to) => {
              move(to, isTerminalStage(to));
            }}
          />
        </DropdownMenuContent>
      </DropdownMenu>

      {!hasMoves && (
        // A stage this build does not recognise. Saying so beats a menu that
        // offers moves nobody can predict the outcome of.
        <p className="text-sm text-muted-foreground">
          This application is at a stage this version does not know, so it cannot be moved here.
        </p>
      )}

      {problem !== null && (
        <Alert variant="destructive" className="sm:max-w-sm">
          <AlertDescription>{problem}</AlertDescription>
        </Alert>
      )}
    </div>
  );
}

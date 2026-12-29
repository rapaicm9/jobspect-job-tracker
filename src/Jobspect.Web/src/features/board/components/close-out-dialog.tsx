"use client";

// Client-owned because a dialog is open or it is not, and because the drop that
// opens this one happens in the browser.

import { useRef, useState } from "react";

import type { ActiveStage, TerminalStage } from "@/lib/enums";
import { cn } from "@/lib/utils";
import { Button } from "@/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/ui/dialog";
import { OutcomeLabel } from "@/ui/outcome-label";

import { describeCard, type BoardCard } from "../board";
import { closeOutcomesFor } from "../drag";

/** The card the zone received, and the column it came from. */
export interface ClosingCard {
  card: BoardCard;
  from: ActiveStage;
}

export interface CloseOutDialogProps {
  /** Null when nothing has been dropped on the zone. */
  closing: ClosingCard | null;
  onDismiss: () => void;
  onPick: (outcome: TerminalStage) => void;
  /**
   * Where focus goes when this closes.
   *
   * It has to be said explicitly, and the reason is the shape of the gesture: a
   * dialog normally returns focus to the trigger that opened it, and this one has
   * no trigger at all - it is opened by a drop. Left to the default, focus lands on
   * the document body.
   *
   * A function, and asked as the dialog goes, because the answer depends on how it
   * was answered: a card that was closed out is not there to go back to.
   */
  returnFocus: () => HTMLElement | null;
}

/**
 * The outcome picker.
 *
 * Not `PanelFormDialog`, which is the shared shell one column over: that one owns
 * its own trigger button, and the whole point here is that the trigger is a
 * gesture.
 *
 * Picking commits. There is no confirm step, because the drop was already the
 * deliberate act and a refusal is recoverable - the card comes back and the board
 * says why, the same as any other refused move.
 */
export function CloseOutDialog({ closing, onDismiss, onPick, returnFocus }: CloseOutDialogProps) {
  // Where focus starts, and it is not an outcome. Picking commits, so one that
  // opened already holding focus would be a key press away from being recorded by
  // somebody who had not read the question.
  const questionRef = useRef<HTMLHeadingElement>(null);

  // The last card this was opened for, kept so the dialog still reads correctly
  // while it animates closed. `closing` is null by then, and rendering nothing
  // would blank the contents a beat before the dialog itself goes. Adjusted
  // during render rather than in an effect, which is the shape React documents
  // for state derived from a prop: it re-renders before anything is painted.
  const [subject, setSubject] = useState(closing);
  if (closing !== null && closing !== subject) setSubject(closing);

  return (
    <Dialog
      open={closing !== null}
      onOpenChange={(open) => {
        if (!open) onDismiss();
      }}
    >
      <DialogContent initialFocus={questionRef} finalFocus={returnFocus}>
        {subject !== null && (
          <>
            <DialogHeader>
              <DialogTitle ref={questionRef} tabIndex={-1} className="outline-none">
                {subject.from === "Offer" ? "How did the offer end?" : "How did it end?"}
              </DialogTitle>
              <DialogDescription>
                {describeCard(subject.card)}, in {subject.from}.
              </DialogDescription>
            </DialogHeader>

            {/* Only the outcomes the pipeline allows from here, which is why Accepted
                is missing from everywhere but Offer: it is earned from an offer, and
                offering it elsewhere would be inviting a refusal. */}
            <div className="flex flex-col gap-1.5">
              {closeOutcomesFor(subject.from).map((outcome) => (
                <Button
                  key={outcome}
                  type="button"
                  variant="outline"
                  size="lg"
                  // Set apart from the three below it, which are ways of not getting
                  // the job.
                  className={cn("justify-start", outcome === "Accepted" && "mb-2.5")}
                  onClick={() => {
                    onPick(outcome);
                  }}
                >
                  <OutcomeLabel outcome={outcome} from={subject.from} />
                </Button>
              ))}
            </div>

            <DialogFooter>
              <Button type="button" variant="ghost" onClick={onDismiss}>
                Cancel
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

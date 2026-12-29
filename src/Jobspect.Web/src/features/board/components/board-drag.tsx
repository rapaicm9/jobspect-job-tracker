"use client";

// The gesture, the write and the refusal.
//
// Nothing here is bound into a Server Action: `moveCard` is called with an object
// from this handler, so there are no bound arguments - the same rule the
// transition menu follows, since a closed-over value is encrypted with the action
// id and a bound one is not.
//
// There is deliberately no `<DragOverlay>`. dnd-kit's default feedback already
// lifts the card into an overlay of its own and moves it, and collision is
// measured against that. Rendering a second one leaves the real draggable sitting
// in its original column, so every drop resolves to the column the card started
// in - or, once the accept rules are on, to nothing at all.

import { Accessibility, KeyboardSensor, StyleInjector } from "@dnd-kit/dom";
import {
  DragDropProvider,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from "@dnd-kit/react";
import { useCallback, useEffect, useOptimistic, useRef, useState, useTransition } from "react";

import { ACTIVE_STAGES, isTerminalStage, type ActiveStage, type TerminalStage } from "@/lib/enums";
import { keyForIntent, type Intent } from "@/lib/idempotency";

import { closeCard } from "../actions/close-card";
import { moveCard } from "../actions/move-card";
import {
  announceDragEnd,
  announceDragOver,
  announceDragStart,
  BOARD_INSTRUCTIONS,
  describeCard,
} from "../announcements";
import { boardKeyboardSensor } from "../board-keyboard-sensor";
import { columnHeadingId, type Board } from "../board";
import {
  applyOptimisticMove,
  CLOSE_OUT_TARGET,
  findCard,
  neighbourOf,
  type OptimisticMove,
} from "../drag";
import { isWorthRetrying, problemFor, successFor, undoneFor, type MoveOutcome } from "../move";

import { BoardColumns } from "./board-columns";
import { BoardMessage, type Message } from "./board-message";
import { CloseOutDialog, type ClosingCard } from "./close-out-dialog";

export interface BoardDragProps {
  board: Board;
  campaignId: string | null;
  /**
   * The request's CSP nonce, read by the page and handed down.
   *
   * dnd-kit injects a stylesheet when a drag starts - it is what positions the
   * lifted card and sets the grab cursor - and `style-src` here is nonce-based
   * with no `'unsafe-inline'`, so an untagged `<style>` element is refused. The
   * visible symptom is a card that lifts and then sits in the top-left corner of
   * the page instead of following the pointer, which reads as a broken drag
   * rather than as a blocked stylesheet.
   */
  nonce: string;
}

/** Each action is bounded to its own kind of stage, so the destination picks between them. */
function write({ card, to }: OptimisticMove, idempotencyKey: string): Promise<MoveOutcome> {
  const applicationId = card.id;

  return isTerminalStage(to)
    ? closeCard({ applicationId, outcome: to, idempotencyKey })
    : moveCard({ applicationId, targetStage: to, idempotencyKey });
}

function isActiveStage(value: string): value is ActiveStage {
  return (ACTIVE_STAGES as readonly string[]).includes(value);
}

export function BoardDrag({ board, campaignId, nonce }: BoardDragProps) {
  /** What the last move did, and what can be done about it. */
  const [message, setMessage] = useState<Message | null>(null);
  const [, startMoving] = useTransition();
  const dismiss = useCallback(() => {
    setMessage(null);
  }, []);

  /** Set by a drop on the close-out zone, cleared by picking or dismissing. */
  const [closing, setClosing] = useState<ClosingCard | null>(null);

  const boardRef = useRef<HTMLDivElement>(null);

  /**
   * Where the picker leaves focus when it closes: the card it was about, or once
   * that card has gone, the one beside it. Null when there is no such card, and
   * then it is the column's heading.
   *
   * Held as an id and looked up at the time, because the answer to the question
   * re-renders the columns and an element found before that may not be in them.
   */
  const returnTo = useRef<{ cardId: string | null; stage: ActiveStage } | null>(null);

  const gripOf = (cardId: string) =>
    boardRef.current?.querySelector<HTMLElement>(`[data-grip="${cardId}"]`) ?? null;

  const returnFocus = () => {
    if (returnTo.current === null) return null;

    const { cardId, stage } = returnTo.current;
    const grip = cardId === null ? null : gripOf(cardId);

    return grip ?? document.getElementById(columnHeadingId(stage));
  };

  /**
   * The card an answer in the message was about, to hand focus to once it is done.
   * The button that was pressed goes with the message it was in.
   */
  const answeredFor = useRef<string | null>(null);
  useEffect(() => {
    if (message === null || message.answering || answeredFor.current === null) return;

    gripOf(answeredFor.current)?.focus();
    answeredFor.current = null;
  }, [message]);

  /**
   * The board as the announcements read it.
   *
   * A ref rather than a closure, and that is a constraint rather than a
   * preference. The Accessibility plugin reads its `announcements` object once,
   * in its constructor, and the plugin registry keys instances by constructor -
   * so re-registering with a fresh object only assigns an `options` property
   * nothing reads again. A closure over the board would be frozen at first mount
   * and would describe columns from before any drag.
   */
  const latest = useRef(board);
  useEffect(() => {
    latest.current = board;
  }, [board]);

  /**
   * dnd-kit's three lifecycle announcements, in the board's own words.
   *
   * Built once, for the reason above: the plugin keeps the object it was
   * constructed with. `undefined` rather than null is what the plugin reads as
   * "say nothing".
   */
  const [announcements] = useState(() => ({
    dragstart({ operation: { source } }: DragStartEvent) {
      const from = String(source?.type ?? "");
      if (source == null || !isActiveStage(from)) return;

      return announceDragStart(latest.current, String(source.id), from) ?? undefined;
    },

    dragover({ operation: { source, target } }: DragOverEvent) {
      if (source == null) return;

      const targetId = target == null ? null : String(target.id);

      return announceDragOver(latest.current, String(source.id), targetId) ?? undefined;
    },

    dragend({ operation: { source, target }, canceled }: DragEndEvent) {
      if (source == null) return;

      const targetId = target == null ? null : String(target.id);

      return announceDragEnd(latest.current, String(source.id), targetId, canceled) ?? undefined;
    },
  }));

  /**
   * The move as it looks before the server has answered.
   *
   * React renders this only while the action is in flight and then goes back to
   * whatever the base value is - here, the columns the server last rendered. Two
   * things follow, and they are the whole design of this screen:
   *
   * A refusal needs no rollback code. Nothing ever really moved, so when the
   * action settles the card is simply back where it was.
   *
   * A success sticks because a Server Action re-renders the route it was called
   * from and returns that payload with its own response, so the base value has
   * already become the board holding the card in its new column by the time the
   * optimistic one stops rendering. There is nothing to refresh and nothing to
   * refetch: a request issued here would race the re-render this very response is
   * delivering, which is the defect the commit before this one removed.
   */
  const [columns, applyMove] = useOptimistic(board.columns, applyOptimisticMove);

  // The key belongs to the destination, so dropping the same card on the same
  // column twice is one intent and dropping it elsewhere is another.
  const intent = useRef<Intent | null>(null);

  /**
   * One optimistic move and the write behind it, whichever gesture raised it.
   *
   * Shared by the drag, the close-out and both answers a message can offer, because
   * they differ only in where the card is going. Everything around that - the key,
   * the transition, what a refusal says - is one behaviour.
   */
  const move = (change: OptimisticMove, { undoing = false } = {}) => {
    const { card, from, to } = change;
    const subject = describeCard(card);

    intent.current = keyForIntent(intent.current, `${card.id}:${to}`);
    const { key } = intent.current;

    startMoving(async () => {
      applyMove(change);

      const result = await write(change, key);

      // Spent. The next drag of this card is a new intent, even to the same
      // destination, because the first one is no longer in flight.
      if (result.kind === "moved") intent.current = null;

      const answer = (next: OptimisticMove, options?: { undoing: boolean }) => () => {
        answeredFor.current = card.id;
        setMessage((current) => (current === null ? null : { ...current, answering: true }));
        move(next, options);
      };

      const problem = problemFor(result, subject, to);

      setMessage(
        problem === null
          ? {
              kind: "moved",
              answering: false,
              text: undoing ? undoneFor(subject, from, to) : successFor(subject, to),
              // Not offered on an undo, which would be a button for changing one's
              // mind for ever.
              action: undoing
                ? null
                : { kind: "undo", run: answer({ card, from: to, to: from }, { undoing: true }) },
            }
          : {
              kind: "refused",
              answering: false,
              text: problem,
              action: isWorthRetrying(result)
                ? { kind: "retry", run: answer(change, { undoing }) }
                : null,
            },
      );
    });
  };

  const closeOut = (outcome: TerminalStage) => {
    if (closing === null) return;

    const { card, from } = closing;
    returnTo.current = { cardId: neighbourOf(columns, card.id)?.id ?? null, stage: from };
    setClosing(null);
    move({ card, from, to: outcome });
  };

  return (
    <DragDropProvider
      // Every default kept, with two swapped for configured copies: the plugin
      // that writes a stylesheet, so it carries the nonce, and the one that
      // speaks, so it speaks about applications rather than about draggable
      // items. Replacing the array outright would drop the auto-scroller and the
      // rest of the accessibility wiring with them.
      plugins={(defaults) => [
        ...defaults.filter((plugin) => plugin !== StyleInjector && plugin !== Accessibility),
        StyleInjector.configure({ nonce }),
        Accessibility.configure({
          // Fixes the live region's element id at `dnd-kit-announcement-board`,
          // which is how a test reads it rather than guessing between this
          // region and the outcome one below.
          id: "board",
          announcements,
          screenReaderInstructions: { draggable: BOARD_INSTRUCTIONS },
        }),
      ]}
      // The stock keyboard sensor moves by pixels. See `board-keyboard-sensor.ts`.
      sensors={(defaults) => [
        ...defaults.filter((sensor) => sensor !== KeyboardSensor),
        boardKeyboardSensor,
      ]}
      onDragStart={() => {
        // Cleared as the next drag begins rather than when the last one ended, so
        // the sentence stays readable for as long as the screen is still.
        setMessage(null);
      }}
      onDragEnd={(event) => {
        const { source, target } = event.operation;

        // Dropped on nothing, or let go with Escape. Neither is a move.
        //
        // `== null` rather than `=== null`, and it is not a style choice: the
        // types say `Droppable | null` and a drop onto no valid target arrives as
        // `undefined`, which a strict comparison lets straight through into a
        // read of `target.id`.
        if (event.canceled || source == null || target == null) return;

        const cardId = String(source.id);
        const from = String(source.type ?? "");
        const to = String(target.id);

        if (!isActiveStage(from)) return;

        const card = findCard(columns, cardId);
        if (card === undefined) return;

        // The close-out zone, checked before the column guard below because it is
        // the one target whose id is not a stage. Nothing is written and nothing
        // moves: the drop asks the question and the picker is where it is
        // answered, so a card that lifted out of its column here would be
        // claiming a decision the user has not made.
        if (to === CLOSE_OUT_TARGET) {
          returnTo.current = { cardId, stage: from };
          setClosing({ card, from });
          return;
        }

        // A drop back where it started is not a transition, and the pipeline
        // would refuse it by name. The accept rules already stop a backward drop
        // registering at all; this covers the same column.
        if (from === to) return;
        if (!isActiveStage(to)) return;

        move({ card, from, to });
      }}
    >
      <div ref={boardRef} className="flex flex-1 flex-col">
        {/* The close-out rail is inside this, in a track of its own after Offer.

            Inert while the picker is open. A modal already hides the columns, but
            dnd-kit hands focus back to the grip when the dropped card settles, a
            quarter of a second after the picker took it - and a grip that cannot
            be focused is the one way to refuse that which has no timing in it. */}
        <BoardColumns columns={columns} campaignId={campaignId} inert={closing !== null} />
      </div>

      <BoardMessage message={message} onDismiss={dismiss} />

      <CloseOutDialog
        closing={closing}
        onDismiss={() => {
          setClosing(null);
        }}
        onPick={closeOut}
        returnFocus={returnFocus}
      />
    </DragDropProvider>
  );
}

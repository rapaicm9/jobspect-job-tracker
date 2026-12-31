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

import { Accessibility, StyleInjector } from "@dnd-kit/dom";
import { DragDropProvider } from "@dnd-kit/react";
import { useCallback, useEffect, useOptimistic, useRef, useState, useTransition } from "react";

import {
  ACTIVE_STAGES,
  isTerminalStage,
  type ActiveStage,
  type Stage,
  type TerminalStage,
} from "@/lib/enums";
import { keyForIntent, type Intent } from "@/lib/idempotency";
import {
  isWorthRetrying,
  problemFor,
  successFor,
  undoneFor,
  type MoveOutcome,
} from "@/lib/move-outcome";
import { createDropdownMenuHandle } from "@/ui/dropdown-menu";
import { MoveMessage, type Message } from "@/ui/move-message";

import { closeCard } from "../actions/close-card";
import { moveCard } from "../actions/move-card";
import { columnHeadingId, describeCard, type Board, type BoardCard } from "../board";
import {
  applyOptimisticMove,
  CLOSE_OUT_TARGET,
  findCard,
  neighbourOf,
  type OptimisticMove,
} from "../drag";
import { cardPointerSensor } from "../pointer-sensor";

import { BoardColumns } from "./board-columns";
import { CardMenu, type CardMenuSubject } from "./card-menu";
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

/**
 * Resolves once a card that has just been dropped has come to rest.
 *
 * It takes a quarter of a second to reach its new column, and a refusal can be back
 * before that. Putting the card in its old column then takes away the place it was
 * on its way to, and it shrinks into the corner of the page instead.
 */
async function landed(): Promise<void> {
  const card = document.querySelector("[data-dnd-dropping]");
  if (card === null) return;

  await Promise.allSettled(card.getAnimations().map((animation) => animation.finished));
}

function isActiveStage(value: string): value is ActiveStage {
  return (ACTIVE_STAGES as readonly string[]).includes(value);
}

export function BoardDrag({ board, campaignId, nonce }: BoardDragProps) {
  /** What the last move did, and what can be done about it. */
  const [message, setMessage] = useState<Message | null>(null);
  const [isMoving, startMoving] = useTransition();
  const dismiss = useCallback(() => {
    setMessage(null);
  }, []);

  /** Set by a drop on the close-out zone, cleared by picking or dismissing. */
  const [closing, setClosing] = useState<ClosingCard | null>(null);

  /** The one menu every card's button opens. */
  const [menu] = useState(() => createDropdownMenuHandle<CardMenuSubject>());

  const boardRef = useRef<HTMLDivElement>(null);

  /**
   * Where focus belongs once a card has been moved, or asked about: on that card,
   * or once it is closed out, on the one beside it. With no such card it is the
   * column's heading.
   *
   * Held as an id and looked up at the time. A move takes the card's button out of
   * the page along with the column it was in, and puts a new one in another.
   */
  const returnTo = useRef<{
    cardId: string | null;
    stage: Stage;
    /** Bring it into view, for a keyboard. Under a pointer the board holds still. */
    reveal: boolean;
  } | null>(null);

  /** Whether a move is still changing the columns, and may yet take focus with it. */
  const settling = useRef(false);

  const findReturn = () => {
    if (returnTo.current === null) return null;

    const { cardId, stage } = returnTo.current;
    const button =
      cardId === null
        ? null
        : boardRef.current?.querySelector<HTMLElement>(`[data-card-menu="${cardId}"]`);

    return button ?? document.getElementById(columnHeadingId(stage));
  };

  /** For the menu and the picker, which give focus away themselves and never scroll to it. */
  const returnFocus = () => {
    const target = findReturn();
    if (returnTo.current?.reveal) target?.scrollIntoView({ block: "nearest", inline: "nearest" });

    return target;
  };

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

  // Focus goes with whatever held it: a card's button into another column, or a
  // message's once it has been answered. Only when it is lost, though - by now it may
  // be somewhere it was put on purpose.
  useEffect(() => {
    if (!settling.current) return;

    if (document.activeElement === null || document.activeElement === document.body) {
      findReturn()?.focus({ preventScroll: returnTo.current?.reveal !== true });
    }

    // Not when the answer arrives, which is before the columns have caught up with
    // it: a refused card is still on its way back, and takes focus with it again.
    if (!isMoving) settling.current = false;
  }, [columns, message, isMoving]);

  // The key belongs to the destination, so dropping the same card on the same
  // column twice is one intent and dropping it elsewhere is another.
  const intent = useRef<Intent | null>(null);

  /**
   * One optimistic move and the write behind it, whichever gesture raised it.
   *
   * Shared by the drag, the menu, the picker and both answers a message can offer,
   * because they differ only in where the card is going. Everything around that - the
   * key, the transition, what a refusal says - is one behaviour.
   */
  const move = (change: OptimisticMove, { undoing = false } = {}) => {
    const { card, from, to } = change;
    const subject = describeCard(card);

    settling.current = true;
    intent.current = keyForIntent(intent.current, `${card.id}:${to}`);
    const { key } = intent.current;

    startMoving(async () => {
      applyMove(change);

      const result = await write(change, key);
      await landed();

      // Spent. The next drag of this card is a new intent, even to the same
      // destination, because the first one is no longer in flight.
      if (result.kind === "moved") intent.current = null;

      const answer = (next: OptimisticMove, options?: { undoing: boolean }) => () => {
        returnTo.current = {
          cardId: card.id,
          stage: isTerminalStage(next.to) ? next.from : next.to,
          reveal: true,
        };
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

  /** Before it goes, while there is still something beside it. */
  const besideOf = (card: BoardCard, stage: ActiveStage, reveal: boolean) => ({
    cardId: neighbourOf(columns, card.id)?.id ?? null,
    stage,
    reveal,
  });

  const closeOut = (outcome: TerminalStage) => {
    if (closing === null) return;

    const { card, from } = closing;
    returnTo.current = besideOf(card, from, false);
    setClosing(null);
    move({ card, from, to: outcome });
  };

  const moveFromMenu = ({ card, stage }: CardMenuSubject, to: Stage, byKeyboard: boolean) => {
    returnTo.current = isTerminalStage(to)
      ? besideOf(card, stage, byKeyboard)
      : { cardId: card.id, stage: to, reveal: byKeyboard };

    setMessage(null);
    move({ card, from: stage, to });
  };

  return (
    <DragDropProvider
      // Every default kept but two. The one that writes a stylesheet is swapped for a
      // copy that carries the nonce, and the one that describes a keyboard drag is
      // left out with the drag it describes: it would make a button of every card.
      plugins={(defaults) => [
        ...defaults.filter((plugin) => plugin !== StyleInjector && plugin !== Accessibility),
        StyleInjector.configure({ nonce }),
      ]}
      sensors={[cardPointerSensor]}
      onDragStart={() => {
        // Cleared as the next drag begins rather than when the last one ended, so
        // the sentence stays readable for as long as the screen is still.
        setMessage(null);
        returnTo.current = null;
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
          returnTo.current = { cardId, stage: from, reveal: false };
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
        {/* The close-out area is inside this, in a track of its own after Offer. */}
        <BoardColumns columns={columns} campaignId={campaignId} menu={menu} />
      </div>

      <CardMenu
        menu={menu}
        onOpen={() => {
          // Closed without a choice, it goes back to the button it was opened from.
          returnTo.current = null;
        }}
        onMove={moveFromMenu}
        returnFocus={returnFocus}
      />

      <MoveMessage message={message} onDismiss={dismiss} />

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

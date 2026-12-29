import {
  ACTIVE_STAGES,
  TERMINAL_STAGES,
  type ActiveStage,
  type Stage,
  type TerminalStage,
} from "@/lib/enums";

import type { BoardCard, BoardColumn } from "./board";

/**
 * The drag's rules, as pure functions over the board.
 *
 * Free of `server-only` and of React, like the mappers beside them: the drag
 * component is where they are used and a test is where they are checked, and
 * neither needs the other.
 */

/**
 * The stages whose cards this column will accept.
 *
 * Every active stage but its own: the pipeline runs in both directions, so a
 * card may skip ahead and may equally be put back where it belongs. Only the
 * column a card is already in refuses it, since a move to the stage it already
 * occupies is not a transition.
 *
 * Handed to dnd-kit as a droppable's `accept`, which it checks against the
 * draggable's `type` - so a drop the pipeline would refuse never registers
 * rather than being caught after the fact. The client's model of the state
 * machine is still only a convenience: the server judges every move and a
 * refusal is still handled.
 */
export function stagesAcceptedBy(stage: ActiveStage): ActiveStage[] {
  return ACTIVE_STAGES.filter((candidate) => candidate !== stage);
}

/**
 * The close-out zone's droppable id.
 *
 * Named here so the zone and the drop handler read one value: the handler tells
 * this target from a column by comparing against it, and a literal in two places
 * is a rename away from a drop that silently resolves to nothing.
 */
export const CLOSE_OUT_TARGET = "close-out";

/**
 * The outcomes a card in this stage may be closed on.
 *
 * Accepted is the exception, and it is the whole reason this is a function of the
 * stage rather than a constant: it has to be earned, so only an application
 * holding an offer can reach it. The other three reach from anywhere.
 *
 * A second transcription of the state machine, like `stagesAcceptedBy` above, and
 * held to `legalMoves` by the same unit test. It cannot call `legalMoves`: that
 * lives behind the applications barrel, which carries `server-only` queries, and
 * this is read by a Client Component.
 */
export function closeOutcomesFor(stage: ActiveStage): TerminalStage[] {
  return TERMINAL_STAGES.filter((outcome) => outcome !== "Accepted" || stage === "Offer");
}

/**
 * Everywhere a card in this stage can go, for its menu.
 *
 * Read off the two rules above rather than stated a third time, so the menu cannot
 * offer a move that a drop would not.
 */
export function movesFrom(stage: ActiveStage): {
  advanceTo: ActiveStage[];
  closeAs: TerminalStage[];
} {
  return {
    advanceTo: ACTIVE_STAGES.filter((target) => stagesAcceptedBy(target).includes(stage)),
    closeAs: closeOutcomesFor(stage),
  };
}

/** The card behind an id, since a drop hands over nothing else. */
export function findCard(columns: BoardColumn[], cardId: string): BoardCard | undefined {
  for (const column of columns) {
    if (column.kind !== "loaded") continue;

    const card = column.cards.find((entry) => entry.id === cardId);
    if (card !== undefined) return card;
  }

  return undefined;
}

/**
 * The card that takes this one's place when it leaves its column, or the one
 * above it when it was the last. Undefined when it was the only card there.
 */
export function neighbourOf(columns: BoardColumn[], cardId: string): BoardCard | undefined {
  for (const column of columns) {
    if (column.kind !== "loaded") continue;

    const at = column.cards.findIndex((entry) => entry.id === cardId);
    if (at >= 0) return column.cards[at + 1] ?? column.cards[at - 1];
  }

  return undefined;
}

export interface OptimisticMove {
  /**
   * The card itself rather than its id. Taking a close-out back puts a card on the
   * board that the board is not holding, so there is nowhere to look it up.
   */
  card: BoardCard;
  /** Any stage, not just an active one, at both ends: see `applyOptimisticMove`. */
  from: Stage;
  to: Stage;
}

/**
 * Newest applied first, ties broken by id descending.
 *
 * The API orders this list `AppliedDate DESC, Id DESC`, and a UUIDv7 is
 * time-ordered, so the tiebreak is not arbitrary - it is "most recently created
 * first" among rows sharing a date. Reproducing both here is what lets an
 * optimistic card land where the next read will actually put it.
 */
function sortsBefore(card: BoardCard, existing: BoardCard): boolean {
  if (card.appliedDate !== existing.appliedDate) {
    return card.appliedDate > existing.appliedDate;
  }

  return card.id > existing.id;
}

function withCardAt(cards: BoardCard[], card: BoardCard): BoardCard[] {
  const at = cards.findIndex((existing) => sortsBefore(card, existing));

  // Appended when it sorts after everything loaded, which is also what happens
  // when it belongs past the end of a truncated column's first page.
  return at < 0 ? [...cards, card] : [...cards.slice(0, at), card, ...cards.slice(at)];
}

/**
 * The move, applied to the columns the server last rendered.
 *
 * The result is optimistic state in React's sense: it renders only while the
 * action is in flight, and the moment that action settles React goes back to
 * whatever the server most recently said. So a refusal needs no rollback code -
 * the card returns because nothing ever really moved it - and a success needs
 * the action to have revalidated this route, or the card returns from a move
 * that actually happened.
 *
 * The card lands where the column's own sort implies rather than at the end.
 * A column showing the first hundred of more receives a drop like any other; it
 * is not a column that refuses work.
 *
 * A close-out needs no branch of its own. `to` is a terminal stage, no column
 * carries one, so the card is taken out of the column it was in and no column
 * receives it - which is exactly what closing an application does to this board.
 * Taking one back is the same thing the other way round.
 */
export function applyOptimisticMove(
  columns: BoardColumn[],
  { card, from, to }: OptimisticMove,
): BoardColumn[] {
  // Nothing to move, so nothing is changed: a card that has already left this
  // column belongs to a drag that has already been reconciled. One coming back from
  // an outcome was in no column, and is reconciled once any of them has it.
  const source = columns.find((column) => column.stage === from);
  const waiting =
    source === undefined
      ? findCard(columns, card.id) === undefined
      : source.kind === "loaded" && source.cards.some((entry) => entry.id === card.id);
  if (!waiting) return columns;

  return columns.map((column) => {
    if (column.kind !== "loaded") return column;

    if (column.stage === from) {
      return { ...column, cards: column.cards.filter((entry) => entry.id !== card.id) };
    }

    if (column.stage === to) {
      return { ...column, cards: withCardAt(column.cards, card) };
    }

    return column;
  });
}

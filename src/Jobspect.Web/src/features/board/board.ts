import { toClosingNote, toDecisionNote, type DateNote } from "@/lib/date-notes";
import { formatDaysAgo, formatShortDate } from "@/lib/dates";
import type { ActiveStage, Stage } from "@/lib/enums";
import { formatMoney, type Money } from "@/lib/money";

/**
 * The board, as the screen needs it.
 *
 * Free of `server-only` on purpose, like the list's and the detail screen's
 * mappers: pure functions over a response shape are testable without a request,
 * and commit 3 turns the card into a Client Component that has to be able to
 * import this.
 */

/**
 * One card. It carries no stage, because the column it is in is the stage - the
 * board asks for one stage per read, so a stage on the card would be a copy of
 * the request rather than a fact about the row.
 *
 * So it carries what every stage has to say about it, and `factsFor` picks. A card
 * is drawn in its new column before the server has answered, and one that knew only
 * its old stage's facts would go on saying them there.
 */
export interface BoardCard {
  id: string;
  role: string;
  companyName: string | null;
  /** Raw, because the columns are sorted by it. */
  appliedDate: string;
  /** "41 days ago", or the date itself when that is still to come. */
  applied: string | null;
  /** When the posting stops taking applications. */
  closing: DateNote | null;
  /** When an offer has to be answered. */
  decision: DateNote | null;
  compensation: string | null;
  /** Null unless the board is showing more than one campaign. */
  campaignName: string | null;
}

export type BoardColumn =
  | { kind: "loaded"; stage: ActiveStage; cards: BoardCard[]; truncated: boolean }
  /**
   * One column's read failed. It costs that column rather than the page: the
   * other three are still the answer to what the reader came for, and a board
   * that blanked to report one outage would take away the three that work.
   */
  | { kind: "failed"; stage: ActiveStage };

/** The heading a column is named by, and where focus lands once it is empty. */
export function columnHeadingId(stage: Stage): string {
  return `board-column-${stage.toLowerCase()}`;
}

export type ClosedCount =
  /** `atLeast` when the read hit its ceiling, which renders as "100+". */
  { kind: "counted"; count: number; atLeast: boolean } | { kind: "failed" };

export interface Board {
  columns: BoardColumn[];
  closed: ClosedCount;
}

/** The fields a card reads. Structural, so an `ApplicationRow` satisfies it. */
export interface BoardCardSource {
  id: string;
  role: string;
  companyName: string | null;
  appliedDate: string;
  applicationDeadline: string | null;
  offerDecisionDeadline: string | null;
  compensation: Money | null;
}

/**
 * `today` is passed in rather than read here. It is the account's own calendar day,
 * which only the server knows - reading the browser's clock in the card would put a
 * different answer in the markup than the one that was rendered, for every reader
 * whose zone disagrees with the account's.
 */
export function toBoardCard(
  source: BoardCardSource,
  today: string,
  campaignName: string | null = null,
): BoardCard {
  return {
    id: source.id,
    role: source.role,
    companyName: source.companyName,
    appliedDate: source.appliedDate,
    applied: formatDaysAgo(source.appliedDate, today) ?? formatShortDate(source.appliedDate, today),
    closing: toClosingNote(source.applicationDeadline, today),
    decision: toDecisionNote(source.offerDecisionDeadline, today),
    compensation: formatMoney(source.compensation),
    campaignName,
  };
}

/**
 * What a card says for being in this stage, on top of what every card says.
 *
 * A posting's closing date stops mattering once somebody has answered. What it pays
 * and when to decide start to matter when there is an offer.
 */
export function factsFor(
  card: BoardCard,
  stage: ActiveStage,
): { note: DateNote | null; compensation: string | null } {
  switch (stage) {
    case "Applied":
      return { note: card.closing, compensation: null };
    case "Offer":
      return { note: card.decision, compensation: card.compensation };
    default:
      return { note: null, compensation: null };
  }
}

/** "Frontend Engineer at Acme", or just the role when no company is recorded. */
export function describeCard(card: BoardCard): string {
  return card.companyName === null ? card.role : `${card.role} at ${card.companyName}`;
}

/** No card to move, and known to be: a column that could not be read may be holding one. */
export function hasNothingActive(columns: BoardColumn[]): boolean {
  return columns.every((column) => column.kind === "loaded" && column.cards.length === 0);
}

/** Nothing recorded at all, as opposed to nothing left in the active stages. */
export function isBoardEmpty(board: Board): boolean {
  return (
    hasNothingActive(board.columns) && board.closed.kind === "counted" && board.closed.count === 0
  );
}

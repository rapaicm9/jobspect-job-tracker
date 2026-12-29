import { daysUntil, formatDaysAgo, formatShortDate } from "@/lib/dates";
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

export interface DateNote {
  /** The date itself, for `<time dateTime>`. */
  date: string;
  label: string;
  /** Close enough to act on, and not gone yet. */
  pressing: boolean;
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
 * How close a date has to be before the card presses it.
 *
 * Three days because that is when the account's own reminders start - the API
 * schedules `ApplicationDeadlineThreeDaysBefore` and `OfferDecisionThreeDaysBefore`
 * - so the chip appears exactly over the window the user is already being told
 * about, rather than on a threshold this client invented.
 */
const NEAR_DAYS = 3;

/**
 * Worded as the posting's date and not as something owed. Everything on this board
 * has been applied to already, so nothing about it can be overdue.
 */
export function toClosingNote(deadline: string | null, today: string): DateNote | null {
  const days = daysUntil(deadline, today);
  if (deadline === null || days === null) return null;

  if (days < 0) {
    return {
      date: deadline,
      label: `Closed ${formatShortDate(deadline, today) ?? deadline}`,
      pressing: false,
    };
  }
  if (days > NEAR_DAYS) return null;

  const label =
    days === 0 ? "Closes today" : days === 1 ? "Closes tomorrow" : `Closes in ${String(days)} days`;

  return { date: deadline, label, pressing: true };
}

/**
 * Said however far off it is, unlike the closing date: it is the one date on this
 * board that is the user's own to meet.
 */
export function toDecisionNote(deadline: string | null, today: string): DateNote | null {
  const days = daysUntil(deadline, today);
  if (deadline === null || days === null) return null;

  const date = formatShortDate(deadline, today) ?? deadline;
  if (days < 0) return { date: deadline, label: `Decision was due ${date}`, pressing: false };

  const label =
    days === 0 ? "Decide today" : days === 1 ? "Decide by tomorrow" : `Decide by ${date}`;

  return { date: deadline, label, pressing: days <= NEAR_DAYS };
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

/**
 * The names to put on the cards, by campaign, or none when they would all be the
 * same one.
 *
 * By what is on the board and not by what the account holds: a second campaign with
 * nothing active in it is not something to tell cards apart by.
 */
export function campaignNamesInView(
  campaignIds: string[],
  campaigns: { id: string; name: string }[],
): Map<string, string> {
  const inView = new Set(campaignIds);
  const names = new Map(
    campaigns.filter(({ id }) => inView.has(id)).map(({ id, name }) => [id, name]),
  );

  return names.size > 1 ? names : new Map<string, string>();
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

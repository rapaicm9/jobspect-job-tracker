import { daysUntil, formatShortDate } from "@/lib/dates";

/**
 * A date with something to say about it, in the one wording every screen gives it.
 * The board says these on its cards and the list in a column.
 */
export interface DateNote {
  /** The date itself, for `<time dateTime>`. */
  date: string;
  label: string;
  /** Close enough to act on, and not gone yet. */
  pressing: boolean;
  /** Gone, and still waiting for an answer. */
  owed?: boolean;
}

/**
 * How close a date has to be before it is pressed.
 *
 * Three days because that is when the account's own reminders start - the API
 * schedules `ApplicationDeadlineThreeDaysBefore` and `OfferDecisionThreeDaysBefore`
 * - so the chip appears exactly over the window the user is already being told
 * about, rather than on a threshold this client invented.
 */
export const NEAR_DAYS = 3;

/**
 * Worded as the posting's date and not as something owed. Everything recorded here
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
 * Said however far off it is, unlike the closing date: it is a date the
 * user has to meet.
 */
export function toDecisionNote(deadline: string | null, today: string): DateNote | null {
  const days = daysUntil(deadline, today);
  if (deadline === null || days === null) return null;

  const date = formatShortDate(deadline, today) ?? deadline;
  if (days < 0) return { date: deadline, label: `Was due ${date}`, pressing: false, owed: true };

  const label =
    days === 0 ? "Decide today" : days === 1 ? "Decide by tomorrow" : `Decide by ${date}`;

  return { date: deadline, label, pressing: days <= NEAR_DAYS };
}

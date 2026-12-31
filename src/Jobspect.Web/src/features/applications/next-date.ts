import { NEAR_DAYS, toClosingNote, toDecisionNote, type DateNote } from "@/lib/date-notes";
import { daysUntil, formatComingDay, formatShortDate } from "@/lib/dates";
import { isActiveStage } from "@/lib/enums";
import { formatTimeInAccountZone, todayInZone } from "@/lib/instants";

import { INTERVIEW_NAMES } from "./interview";
import { describeRow, type ApplicationRow } from "./to-application-row";

/** When and where a date is being read. Only the server knows either. */
export interface Reading {
  /** The account's own calendar day. */
  today: string;
  timeZoneId: string | null;
}

interface Ahead {
  /** The calendar day it falls on, where the account is. */
  day: string;
  /** Within the day. A date is over at the end of its day, so an interview comes first. */
  time: string;
  note: DateNote;
}

const END_OF_DAY = "24:00";

function sooner(a: Ahead, b: Ahead): number {
  return `${a.day} ${a.time}` < `${b.day} ${b.time}` ? -1 : 1;
}

function interviewAhead(
  { nextInterview }: ApplicationRow,
  { today, timeZoneId }: Reading,
): Ahead | null {
  if (nextInterview === null) return null;

  const { scheduledAt } = nextInterview;
  const time = formatTimeInAccountZone(scheduledAt, timeZoneId);
  if (time === null) return null;

  const day = todayInZone(timeZoneId, Date.parse(scheduledAt));
  const days = daysUntil(day, today) ?? 0;
  const when =
    days <= 0
      ? "today"
      : days === 1
        ? "tomorrow"
        : days <= NEAR_DAYS
          ? `in ${String(days)} days`
          : (formatShortDate(day, today) ?? day);

  return {
    day,
    time,
    note: { date: scheduledAt, label: `Interview ${when}`, pressing: days <= NEAR_DAYS },
  };
}

function isAhead(date: string | null, today: string): date is string {
  const days = daysUntil(date, today);
  return days !== null && days >= 0;
}

function closingAhead(row: ApplicationRow, { today }: Reading): Ahead | null {
  const date = row.applicationDeadline;
  if (row.stage !== "Applied" || !isAhead(date, today)) return null;

  // Said on the board only once it is near. A column of next dates has to have it
  // however far off it is.
  const note = toClosingNote(date, today) ?? {
    date,
    label: `Closes ${formatShortDate(date, today) ?? date}`,
    pressing: false,
  };

  return { day: date, time: END_OF_DAY, note };
}

/**
 * The next thing with a date on it, or null when nothing is ahead.
 *
 * What counts is the API's rule for the order this column is sorted in, said again
 * here because the row carries the dates and not the answer: an interview, the
 * posting's closing date until somebody has replied, and an offer's decision date -
 * which stays once it has gone, because an answer is still owed.
 */
export function nextDateOf(row: ApplicationRow, reading: Reading): DateNote | null {
  if (!isActiveStage(row.stage)) return null;

  const decision =
    row.stage === "Offer" ? toDecisionNote(row.offerDecisionDeadline, reading.today) : null;

  const ahead = [interviewAhead(row, reading), closingAhead(row, reading)];
  if (decision !== null && isAhead(decision.date, reading.today)) {
    ahead.push({ day: decision.date, time: END_OF_DAY, note: decision });
  }

  const [next] = ahead.filter((each) => each !== null).sort(sooner);

  return next?.note ?? decision;
}

/** Something the user has to turn up to or answer. */
export interface OwnDate {
  applicationId: string;
  /** For `<time dateTime>`: an instant for an interview, a date for a decision. */
  dateTime: string;
  /** "Tomorrow, 10:30", or "Mon 4 Jan" for a decision, which has no hour. */
  when: string;
  /** "Technical interview: Senior Backend Engineer at Monzo". */
  what: string;
}

/**
 * The dates in these applications that are the user's own, soonest first.
 *
 * A posting's closing date is not one of them. The application is already in, so
 * when it closes asks nothing of anybody.
 */
export function ownDatesOf(rows: readonly ApplicationRow[], reading: Reading): OwnDate[] {
  const { today, timeZoneId } = reading;

  return rows
    .filter(({ stage }) => isActiveStage(stage))
    .flatMap((row) => {
      const found: (OwnDate & { day: string; time: string })[] = [];
      const interview = interviewAhead(row, reading);

      if (interview !== null && row.nextInterview !== null) {
        const { scheduledAt, type } = row.nextInterview;
        found.push({
          applicationId: row.id,
          day: interview.day,
          time: interview.time,
          dateTime: scheduledAt,
          when: `${formatComingDay(interview.day, today) ?? interview.day}, ${formatTimeInAccountZone(scheduledAt, timeZoneId) ?? ""}`,
          what: `${INTERVIEW_NAMES[type ?? "Other"]}: ${describeRow(row)}`,
        });
      }

      const decideBy = row.offerDecisionDeadline;
      if (row.stage === "Offer" && isAhead(decideBy, today)) {
        found.push({
          applicationId: row.id,
          day: decideBy,
          time: END_OF_DAY,
          dateTime: decideBy,
          when: formatComingDay(decideBy, today) ?? decideBy,
          what: `Decide on the offer: ${describeRow(row)}`,
        });
      }

      return found;
    })
    .sort((a, b) => (`${a.day} ${a.time}` < `${b.day} ${b.time}` ? -1 : 1))
    .map(({ applicationId, dateTime, when, what }) => ({ applicationId, dateTime, when, what }));
}

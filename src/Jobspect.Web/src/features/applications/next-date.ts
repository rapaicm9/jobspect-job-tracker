import { NEAR_DAYS, toClosingNote, toDecisionNote, type DateNote } from "@/lib/date-notes";
import { daysUntil, formatComingDay, formatShortDate } from "@/lib/dates";
import { isActiveStage } from "@/lib/enums";
import { formatTimeInAccountZone, todayInZone } from "@/lib/instants";

import { INTERVIEW_NAMES, INTERVIEW_TYPE_LABELS } from "./interview";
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

/**
 * How long an interview that has been is worth asking about, in days.
 *
 * The API's own figure, for the order this column is sorted in. Waiting weeks to hear
 * back is ordinary, and every such interview would stand in front of the next one.
 */
const DAYS_TO_RECORD_AN_INTERVIEW = 7;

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

/** One that has been, and how many days ago. */
function interviewGone(
  { lastInterview }: ApplicationRow,
  { today, timeZoneId }: Reading,
): { note: DateNote; daysAgo: number } | null {
  if (lastInterview === null) return null;

  const { scheduledAt } = lastInterview;
  const instant = Date.parse(scheduledAt);
  if (Number.isNaN(instant)) return null;

  const day = todayInZone(timeZoneId, instant);
  const daysAgo = -(daysUntil(day, today) ?? 0);
  const when =
    daysAgo <= 0 ? "today" : daysAgo === 1 ? "yesterday" : (formatShortDate(day, today) ?? day);

  return { note: { date: scheduledAt, label: `Interviewed ${when}`, pressing: false }, daysAgo };
}

function isAhead(date: string | null, today: string): date is string {
  const days = daysUntil(date, today);
  return days !== null && days >= 0;
}

function closingAhead(row: ApplicationRow, { today }: Reading): Ahead | null {
  const date = row.applicationDeadline;
  if (row.stage !== "Applied" || !isAhead(date, today)) return null;

  // Said on the board only once it is near. A column of next dates has to have it
  // however far off it is, and never presses it: the application is in, so a closing
  // date asks nothing of anybody, and a chip on it would compete with one that does.
  const label =
    toClosingNote(date, today)?.label ?? `Closes ${formatShortDate(date, today) ?? date}`;

  return { day: date, time: END_OF_DAY, note: { date, label, pressing: false } };
}

/**
 * The next thing with a date on it, or null when nothing is ahead.
 *
 * What counts is the API's rule for the order this column is sorted in, said again
 * here because the row carries the dates and not the answer: an interview, the
 * posting's closing date until somebody has replied, and an offer's decision date -
 * which stays once it has gone, because an answer is still owed. After those comes an
 * interview with no result on record, which the row says for as long as that is so.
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

  return next?.note ?? decision ?? interviewGone(row, reading)?.note ?? null;
}

/** Something the user has to turn up to or answer. */
export interface OwnDate {
  applicationId: string;
  /** For `<time dateTime>`: an instant for an interview, a date for a decision. */
  dateTime: string;
  /** "Tomorrow, 10:30", or "By Mon 4 Jan" for a decision, which has no hour. */
  when: string;
  /** "Technical interview: Senior Backend Engineer at Monzo". */
  what: string;
  /** "Technical, Monzo", for where there is one line for all of it. */
  brief: string;
}

interface Found extends OwnDate {
  /** Sorts as text, in the order the dates fall. */
  at: string;
}

/** "By Mon 4 Jan". Today needs no "by", and an interview's day never has one. */
function decideBy(date: string, today: string): string {
  const day = formatComingDay(date, today) ?? date;

  return daysUntil(date, today) === 0 ? day : `By ${day === "Tomorrow" ? "tomorrow" : day}`;
}

/** What tells one from another in the fewest words. */
function whereTo({ companyName, role }: ApplicationRow): string {
  return companyName ?? role;
}

/** What has gone and is still owed something: an answer, and then a result. */
function owedIn(row: ApplicationRow, reading: Reading): Found | null {
  const { today } = reading;
  const decision = row.offerDecisionDeadline;
  const shared = { applicationId: row.id };

  if (row.stage === "Offer" && decision !== null && (daysUntil(decision, today) ?? 0) < 0) {
    return {
      ...shared,
      // Before every interview, whenever it was: this one can cost the job.
      at: `0 ${decision}`,
      dateTime: decision,
      when: `Was due ${formatShortDate(decision, today) ?? decision}`,
      what: `Answer the offer: ${describeRow(row)}`,
      brief: `Offer, ${whereTo(row)}`,
    };
  }

  const interview = row.nextInterview === null ? interviewGone(row, reading) : null;
  if (interview === null || interview.daysAgo > DAYS_TO_RECORD_AN_INTERVIEW) return null;

  return {
    ...shared,
    at: `1 ${interview.note.date}`,
    dateTime: interview.note.date,
    when: interview.note.label,
    what: `Record how it went: ${describeRow(row)}`,
    brief: whereTo(row),
  };
}

function aheadIn(row: ApplicationRow, reading: Reading): Found[] {
  const { today, timeZoneId } = reading;
  const found: Found[] = [];
  const interview = interviewAhead(row, reading);

  if (interview !== null && row.nextInterview !== null) {
    const { scheduledAt, type } = row.nextInterview;
    found.push({
      applicationId: row.id,
      at: `${interview.day} ${interview.time}`,
      dateTime: scheduledAt,
      when: `${formatComingDay(interview.day, today) ?? interview.day}, ${formatTimeInAccountZone(scheduledAt, timeZoneId) ?? ""}`,
      what: `${INTERVIEW_NAMES[type ?? "Other"]}: ${describeRow(row)}`,
      brief:
        type === null || type === "Other"
          ? whereTo(row)
          : `${INTERVIEW_TYPE_LABELS[type]}, ${whereTo(row)}`,
    });
  }

  const decision = row.offerDecisionDeadline;
  if (row.stage === "Offer" && isAhead(decision, today)) {
    found.push({
      applicationId: row.id,
      at: `${decision} ${END_OF_DAY}`,
      dateTime: decision,
      when: decideBy(decision, today),
      what: `Decide on the offer: ${describeRow(row)}`,
      brief: `Offer, ${whereTo(row)}`,
    });
  }

  return found;
}

/** One to look at, and the two after it. */
const SHOWN = 3;

/**
 * The dates in these applications that are the user's own and worth showing first.
 *
 * What has gone and is still owed something leads: an offer nobody has answered, then an
 * interview with no result. After it comes what is ahead, soonest first. What has gone
 * takes two of the places at most while anything is ahead, so that it cannot hide the
 * next interview.
 *
 * A posting's closing date is not one of them. The application is already in, so when it
 * closes asks nothing of anybody.
 */
export function ownDatesOf(rows: readonly ApplicationRow[], reading: Reading): OwnDate[] {
  const open = rows.filter(({ stage }) => isActiveStage(stage));
  const inOrder = (found: Found[]) => found.sort((a, b) => (a.at < b.at ? -1 : 1));

  const owed = inOrder(open.map((row) => owedIn(row, reading)).filter((each) => each !== null));
  const ahead = inOrder(open.flatMap((row) => aheadIn(row, reading)));

  return [...owed.slice(0, ahead.length > 0 ? SHOWN - 1 : SHOWN), ...ahead]
    .slice(0, SHOWN)
    .map(({ applicationId, dateTime, when, what, brief }) => ({
      applicationId,
      dateTime,
      when,
      what,
      brief,
    }));
}

/** What the strip over the list has to say, when it could be read. */
export type ComingUp = { kind: "loaded"; dates: OwnDate[] } | { kind: "failed" };

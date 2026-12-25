import { formatDate } from "@/lib/dates";
import { toReminderKind, type ReminderKind } from "@/lib/enums";
import { formatInAccountZone, todayInZone } from "@/lib/instants";

/** What the application a reminder is about is called. */
export interface ReminderSubject {
  role: string;
  companyName: string | null;
}

export interface Reminder {
  id: string;
  /** `null` for a kind this build has never heard of, which still has a date. */
  kind: ReminderKind | null;
  /** The moment it was for, which is what the feed is ordered by. */
  dueAt: string;
  applicationId: string;
  subjectAt: string | null;
  subjectDate: string | null;
  dismissed: boolean;
  /** `null` when the names could not be read. The reminder still stands. */
  subject: ReminderSubject | null;
}

export interface ReminderPage {
  reminders: Reminder[];
  nextCursor: string | null;
}

/** The response fields this reads. Structural, so the DTO satisfies it. */
export interface ReminderDto {
  id: string;
  kind: string;
  dueAt: string;
  applicationId: string;
  subjectAt: string | null;
  subjectDate: string | null;
  dismissed: boolean;
}

export function toReminder(
  dto: ReminderDto,
  subjects: ReadonlyMap<string, ReminderSubject>,
): Reminder {
  return {
    id: dto.id,
    kind: toReminderKind(dto.kind),
    dueAt: dto.dueAt,
    applicationId: dto.applicationId,
    subjectAt: dto.subjectAt,
    subjectDate: dto.subjectDate,
    dismissed: dto.dismissed,
    subject: subjects.get(dto.applicationId) ?? null,
  };
}

/**
 * What it was about, in words that stay true.
 *
 * The date itself rather than "tomorrow" or "in an hour". Those were right when
 * the reminder arrived and are wrong whenever the feed is read later.
 */
export function describeReminder(reminder: Reminder, timeZoneId: string | null): string {
  const day = formatDate(reminder.subjectDate);

  switch (reminder.kind) {
    case "InterviewMorningBefore":
    case "InterviewHourBefore":
      return withDate("Interview", formatInAccountZone(reminder.subjectAt, timeZoneId));

    case "ApplicationDeadlineThreeDaysBefore":
    case "ApplicationDeadlineMorningOf":
      return withDate("Application deadline", day);

    case "OfferDecisionThreeDaysBefore":
    case "OfferDecisionDayBefore":
    case "OfferDecisionMorningOf":
      return withDate("Offer decision due", day);

    case "FollowUp":
      return "No reply yet. Consider following up";

    case null:
      return "Reminder";
  }
}

function withDate(what: string, when: string | null): string {
  return when === null ? what : `${what} on ${when}`;
}

export interface ReminderDay {
  /** `YYYY-MM-DD` where the account is. */
  day: string;
  reminders: Reminder[];
}

/** Consecutive reminders that fell on one day for the account, in feed order. */
export function groupByDay(
  reminders: readonly Reminder[],
  timeZoneId: string | null,
): ReminderDay[] {
  const days: ReminderDay[] = [];

  for (const reminder of reminders) {
    const day = todayInZone(timeZoneId, Date.parse(reminder.dueAt));
    const last = days.at(-1);

    if (last?.day === day) last.reminders.push(reminder);
    else days.push({ day, reminders: [reminder] });
  }

  return days;
}

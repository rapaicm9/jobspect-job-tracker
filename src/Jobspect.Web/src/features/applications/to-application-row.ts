import type { Money } from "@/lib/money";
import {
  isActiveStage,
  toInterviewType,
  toStage,
  toWorkMode,
  type ActiveStage,
  type InterviewType,
  type Stage,
  type UnknownStage,
  type WorkMode,
} from "@/lib/enums";

/**
 * One row of the list, as the screen needs it.
 *
 * Raw values rather than formatted ones: a date cell renders both, the label for
 * a reader and the ISO value for `<time dateTime>`, and a formatter that ran in
 * here would have thrown the second one away. The enums arrive guarded, which is
 * the one transformation worth doing once rather than per cell.
 *
 * Free of `server-only` on purpose - this is a pure function over a response
 * shape, and keeping it importable is what lets it be tested without a request.
 */
export interface ApplicationRow {
  id: string;
  campaignId: string;
  role: string;
  companyName: string | null;
  stage: Stage | UnknownStage;
  /**
   * How far along the pipeline it is, or was when it closed. Null for a stage this
   * build does not know, and for a closed one nobody recorded the closing of.
   */
  pipelineStage: ActiveStage | null;
  appliedDate: string;
  applicationDeadline: string | null;
  /** Kept by an application that has left Offer, so it means nothing without the stage. */
  offerDecisionDeadline: string | null;
  /** The soonest still to come. Null on a closed application. */
  nextInterview: InterviewDate | null;
  /** One that has been and has no result on record, until something settles it. */
  lastInterview: InterviewDate | null;
  source: string | null;
  compensation: Money | null;
  location: string | null;
  workMode: WorkMode | null;
  /** The answers asked for with the list, by field. Empty unless some were. */
  customFields: Record<string, unknown>;
}

export interface InterviewDate {
  scheduledAt: string;
  type: InterviewType | null;
}

/** The response fields this reads. Structural, so the DTO satisfies it. */
export interface ApplicationSummary {
  id: string;
  campaignId: string;
  role: string;
  companyName: null | string;
  stage: string;
  pipelineStage: null | string;
  appliedDate: string;
  applicationDeadline: null | string;
  offerDecisionDeadline: null | string;
  nextInterview: null | { scheduledAt: string; type: string };
  lastInterview: null | { scheduledAt: string; type: string };
  source: null | string;
  compensation: null | { amount: number; currency: string };
  location: null | string;
  workMode: null | string;
  customFields: Record<string, unknown>;
}

function toInterviewDate(interview: ApplicationSummary["nextInterview"]): InterviewDate | null {
  return interview && { scheduledAt: interview.scheduledAt, type: toInterviewType(interview.type) };
}

export function toApplicationRow(summary: ApplicationSummary): ApplicationRow {
  const pipelineStage = toStage(summary.pipelineStage);

  return {
    id: summary.id,
    campaignId: summary.campaignId,
    role: summary.role,
    companyName: summary.companyName,
    // Never throws and never drops the row: a stage this build has not heard of
    // is reported once and rendered plainly, because losing an application off a
    // list is worse than showing an unfamiliar word.
    stage: toStage(summary.stage),
    pipelineStage: isActiveStage(pipelineStage) ? pipelineStage : null,
    appliedDate: summary.appliedDate,
    applicationDeadline: summary.applicationDeadline,
    offerDecisionDeadline: summary.offerDecisionDeadline,
    nextInterview: toInterviewDate(summary.nextInterview),
    lastInterview: toInterviewDate(summary.lastInterview),
    source: summary.source,
    compensation: summary.compensation,
    location: summary.location,
    workMode: toWorkMode(summary.workMode),
    customFields: summary.customFields,
  };
}

/** "Frontend Engineer at Acme", or just the role when no company is recorded. */
export function describeRow({ role, companyName }: ApplicationRow): string {
  return companyName === null ? role : `${role} at ${companyName}`;
}

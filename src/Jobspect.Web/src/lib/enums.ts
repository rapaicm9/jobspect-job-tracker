// The contract carries these as `enum:` arrays, but a generated union is only
// as current as the last regeneration, and an older server can still send a
// member this build has never heard of. These are the client's own copy, and
// `enum-agreement.test.ts` asserts each one still equals the contract's.
//
// Here rather than beside the API client because both sides need them as
// values: a select renders its options from one and a form schema narrows to
// one, and a Client Component cannot reach anything marked server-only. Nothing
// in this file holds a secret or a handle - it is hand-written contract
// knowledge and pure functions over it.

export const ACTIVE_STAGES = ["Applied", "Screening", "Interview", "Offer"] as const;

export const TERMINAL_STAGES = ["Accepted", "Rejected", "Withdrawn", "Ghosted"] as const;

// Order matters: the board reads the active four as columns left to right, and
// the funnel reads them as its steps.
export const STAGES = [...ACTIVE_STAGES, ...TERMINAL_STAGES] as const;

export const WORK_MODES = ["Onsite", "Hybrid", "Remote"] as const;

export const CUSTOM_FIELD_TYPES = [
  "Text",
  "Number",
  "Date",
  "Checkbox",
  "SingleSelect",
  "MultiSelect",
  "Url",
] as const;

export const CONTACT_ROLES = [
  "Recruiter",
  "HiringManager",
  "Interviewer",
  "Referral",
  "Other",
] as const;

export const ACTIVITY_KINDS = ["Created", "StageChanged", "Note"] as const;

export const INTERVIEW_TYPES = [
  "PhoneScreen",
  "Technical",
  // Casing and all: the members travel verbatim, so this is not HRInterview.
  "HrInterview",
  "Onsite",
  "Other",
] as const;

export const INTERVIEW_FORMATS = ["Remote", "Onsite", "Phone"] as const;

export const INTERVIEW_OUTCOMES = ["Pending", "Passed", "Failed", "Cancelled"] as const;

export const PLAN_TIERS = ["Free", "Pro"] as const;

export const REMINDER_KINDS = [
  "InterviewMorningBefore",
  "InterviewHourBefore",
  "ApplicationDeadlineThreeDaysBefore",
  "ApplicationDeadlineMorningOf",
  "OfferDecisionThreeDaysBefore",
  "OfferDecisionDayBefore",
  "OfferDecisionMorningOf",
  "FollowUp",
] as const;

export const TRANSITION_KINDS = [
  "Advance",
  "StepBack",
  "Terminal",
  "Reopen",
  "Reclassify",
] as const;

/** What became of one move among several. The contract calls it `MoveOutcome`. */
export const MOVE_ANSWERS = ["Moved", "Illegal", "NotFound"] as const;

// The one union with no counterpart in the contract: entitlements are never
// serialised as a typed member, so the agreement test cannot check this and the
// only source is the backend's Billing contracts. Changing it is a manual step.
export const ENTITLEMENTS = [
  "CustomFields",
  "FullAnalytics",
  "FollowUpRules",
  "MultipleCampaigns",
  "Export",
] as const;

export type Stage = (typeof STAGES)[number];
export type ActiveStage = (typeof ACTIVE_STAGES)[number];
export type TerminalStage = (typeof TERMINAL_STAGES)[number];
export type WorkMode = (typeof WORK_MODES)[number];
export type CustomFieldType = (typeof CUSTOM_FIELD_TYPES)[number];
export type ContactRole = (typeof CONTACT_ROLES)[number];
export type ActivityKind = (typeof ACTIVITY_KINDS)[number];
export type InterviewType = (typeof INTERVIEW_TYPES)[number];
export type InterviewFormat = (typeof INTERVIEW_FORMATS)[number];
export type InterviewOutcome = (typeof INTERVIEW_OUTCOMES)[number];
export type PlanTier = (typeof PLAN_TIERS)[number];
export type ReminderKind = (typeof REMINDER_KINDS)[number];
export type TransitionKind = (typeof TRANSITION_KINDS)[number];
export type MoveAnswer = (typeof MOVE_ANSWERS)[number];
export type Entitlement = (typeof ENTITLEMENTS)[number];

/** A stage the server sent that this build does not recognise. */
export const UNKNOWN_STAGE = "Unknown";
export type UnknownStage = typeof UNKNOWN_STAGE;

export type UnknownMemberReporter = (union: string, value: string) => void;

let reportUnknown: UnknownMemberReporter = () => undefined;

/**
 * Who hears about a member this build does not know. Set by the API client,
 * which every response passes through; a browser has nobody to tell.
 */
export function setUnknownMemberReporter(reporter: UnknownMemberReporter): void {
  reportUnknown = reporter;
}

function guard<const T extends readonly string[]>(union: string, members: T) {
  const known: ReadonlySet<string> = new Set(members);

  return (value: string | null | undefined): T[number] | null => {
    // Absent is an answer. Only a member that is there and unrecognised means
    // the contract has moved.
    if (typeof value !== "string") return null;
    if (known.has(value)) return value as T[number];

    reportUnknown(union, value);
    return null;
  };
}

export const toWorkMode = guard("WorkMode", WORK_MODES);
export const toCustomFieldType = guard("CustomFieldType", CUSTOM_FIELD_TYPES);
export const toContactRole = guard("ContactRole", CONTACT_ROLES);
export const toActivityKind = guard("ActivityKind", ACTIVITY_KINDS);
export const toInterviewType = guard("InterviewType", INTERVIEW_TYPES);
export const toInterviewFormat = guard("InterviewFormat", INTERVIEW_FORMATS);
export const toInterviewOutcome = guard("InterviewOutcome", INTERVIEW_OUTCOMES);
export const toPlanTier = guard("PlanTier", PLAN_TIERS);
export const toReminderKind = guard("ReminderKind", REMINDER_KINDS);
export const toTransitionKind = guard("TransitionKind", TRANSITION_KINDS);
export const toMoveAnswer = guard("MoveOutcome", MOVE_ANSWERS);
export const toEntitlement = guard("Entitlement", ENTITLEMENTS);

const toKnownStage = guard("Stage", STAGES);

/**
 * Unlike its siblings this never returns null and never throws. An unrecognised
 * stage is a contract that moved under us, and the board renders it as a fifth
 * muted column rather than losing the application or crashing the page.
 */
export function toStage(value: string | null | undefined): Stage | UnknownStage {
  return toKnownStage(value) ?? UNKNOWN_STAGE;
}

export function isActiveStage(stage: Stage | UnknownStage): stage is ActiveStage {
  return (ACTIVE_STAGES as readonly string[]).includes(stage);
}

export function isTerminalStage(stage: Stage | UnknownStage): stage is TerminalStage {
  return (TERMINAL_STAGES as readonly string[]).includes(stage);
}

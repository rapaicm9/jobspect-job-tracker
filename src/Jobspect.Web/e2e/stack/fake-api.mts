// Stands in for Jobspect.Api so the authenticated suite can sign a browser in.
//
// A separate process rather than MSW, because the code under test runs in the
// Next server: an in-process interceptor in the Playwright runner would never
// see the call. It still mocks the HTTP boundary and nothing above it - the
// Server Actions, the session store and the DAL are all the real ones.
//
// `.mts` rather than `.ts`: the package declares no "type": "module", so Node
// would load a .ts file as CommonJS and refuse the imports below. The .mts
// extension is unambiguously ESM, and Node 24 strips the types on its own.
//
// The identity model here is a stub - tokens are random strings, passwords are
// compared literally, everything lives in a Map and dies with the process. What
// it does honour is the contract's shapes, so the type-only import below turns a
// backend response change into a failed typecheck rather than a puzzling spec.

import { randomUUID } from "node:crypto";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";

import type { components } from "../../src/server/api/schema";

type AuthTokensResponse = components["schemas"]["AuthTokensResponse"];
type AccountResponse = components["schemas"]["AccountResponse"];
type UpdateAccountRequest = components["schemas"]["UpdateAccountRequest"];
type ApplicationResponse = components["schemas"]["ApplicationResponse"];
type ApplicationSummaryResponse = components["schemas"]["ApplicationSummaryResponse"];
type ApplicationMoveResponse = components["schemas"]["ApplicationMoveResponse"];
type TransitionApplicationsRequest = components["schemas"]["TransitionApplicationsRequest"];
type TransitionApplicationsResponse = components["schemas"]["TransitionApplicationsResponse"];
type CampaignResponse = components["schemas"]["CampaignResponse"];
type ContactResponse = components["schemas"]["ContactResponse"];
type CustomFieldResponse = components["schemas"]["CustomFieldResponse"];
type InterviewResponse = components["schemas"]["InterviewResponse"];
type ActivityEntryResponse = components["schemas"]["ActivityEntryResponse"];
type ActivityPage = components["schemas"]["PagedResponseOfActivityEntryResponse"];
type ApplicationPage = components["schemas"]["PagedResponseOfApplicationSummaryResponse"];
type ContactPage = components["schemas"]["PagedResponseOfContactResponse"];
type InterviewPage = components["schemas"]["PagedResponseOfInterviewResponse"];
type AnalyticsOverviewResponse = components["schemas"]["AnalyticsOverviewResponse"];
type AnalyticsInsightsResponse = components["schemas"]["AnalyticsInsightsResponse"];
type CustomFieldChartResponse = components["schemas"]["CustomFieldChartResponse"];
type WeeklyGoalResponse = components["schemas"]["WeeklyGoalResponse"];
type SetWeeklyGoalRequest = components["schemas"]["SetWeeklyGoalRequest"];
type PlanStatusResponse = components["schemas"]["PlanStatusResponse"];
type PlanTier = components["schemas"]["PlanTier"];
type CreateApplicationRequest = components["schemas"]["CreateApplicationRequest"];
type UpdateApplicationRequest = components["schemas"]["UpdateApplicationRequest"];
type CreateInterviewRequest = components["schemas"]["CreateInterviewRequest"];
type UpdateInterviewRequest = components["schemas"]["UpdateInterviewRequest"];
type CreateContactRequest = components["schemas"]["CreateContactRequest"];
type UpdateContactRequest = components["schemas"]["UpdateContactRequest"];
type CreateCampaignRequest = components["schemas"]["CreateCampaignRequest"];
type UpdateCampaignRequest = components["schemas"]["UpdateCampaignRequest"];
type ReminderResponse = components["schemas"]["ReminderResponse"];
type ReminderPage = components["schemas"]["PagedResponseOfReminderResponse"];
type UnreadCountResponse = components["schemas"]["UnreadCountResponse"];
type ReminderRuleResponse = components["schemas"]["ReminderRuleResponse"];
type SetReminderRuleRequest = components["schemas"]["SetReminderRuleRequest"];
type CreateCustomFieldRequest = components["schemas"]["CreateCustomFieldRequest"];
type UpdateCustomFieldRequest = components["schemas"]["UpdateCustomFieldRequest"];
type RegisterRequest = components["schemas"]["RegisterRequest"];
type LoginRequest = components["schemas"]["LoginRequest"];
type RefreshRequest = components["schemas"]["RefreshRequest"];
type LogoutRequest = components["schemas"]["LogoutRequest"];

/**
 * The calls a spec can arm to fail: the three reads the detail screen degrades
 * one panel over rather than failing on, plus the one write on that screen.
 */
type FailableCall =
  | "custom-fields"
  | "contacts"
  | "interviews"
  | "activity"
  | "add-note"
  | "create-application"
  | "create-interview"
  | "create-contact"
  | "transition-in-flight"
  | "transition-unavailable"
  | "transition-illegal"
  | "delete-application"
  | "analytics-overview"
  | "analytics-insights"
  | "analytics-goal"
  | "analytics-chart"
  | "set-goal"
  | "clear-goal"
  | "purchase"
  | "export"
  | "delete-account"
  | "delete-campaign"
  | "search"
  | "clear-rule"
  | "reminders"
  | "reminder-subjects"
  | "dismiss";

/** The armings that outlive their first refusal. See `isFailing`. */
const FAILING_READS: ReadonlySet<FailableCall> = new Set([
  "reminders",
  "reminder-subjects",
  "custom-fields",
  "contacts",
  "interviews",
  "analytics-overview",
  "analytics-insights",
  "analytics-goal",
  "analytics-chart",
]);

const APPLICATION_PATH = /^\/api\/v1\/applications\/([^/]+)$/;
const INTERVIEWS_PATH = /^\/api\/v1\/applications\/([^/]+)\/interviews$/;
const INTERVIEW_PATH = /^\/api\/v1\/applications\/([^/]+)\/interviews\/([^/]+)$/;
const CUSTOM_FIELD_PATH = /^\/api\/v1\/custom-fields\/([^/]+)$/;
const DISMISS_PATH = /^\/api\/v1\/reminders\/([^/]+)\/dismiss$/;
const CAMPAIGN_PATH = /^\/api\/v1\/campaigns\/([^/]+)$/;
const CONTACT_PATH = /^\/api\/v1\/contacts\/([^/]+)$/;
const ACTIVITY_PATH = /^\/api\/v1\/applications\/([^/]+)\/activity$/;
const TRANSITION_PATH = /^\/api\/v1\/applications\/([^/]+)\/transition$/;

type StageName = ApplicationResponse["stage"];
type TransitionKind = NonNullable<ActivityEntryResponse["transitionKind"]>;

/** The live pipeline in order, as the aggregate holds it. */
const PIPELINE: StageName[] = ["Applied", "Screening", "Interview", "Offer"];

const OUTCOMES: StageName[] = ["Accepted", "Rejected", "Withdrawn", "Ghosted"];

function toStageName(value: string): StageName | undefined {
  return [...PIPELINE, ...OUTCOMES].find((stage) => stage === value);
}

/**
 * The state machine, transcribed from the aggregate rather than from the client.
 *
 * The whole value of a fake here is that it refuses what the real one refuses:
 * the client's model is a convenience, and this is what lets a spec drive a move
 * the menu would never offer and still get the real answer.
 */
function transitionKindOf(from: StageName, to: StageName): TransitionKind | null {
  if (from === to) return null;

  const fromActive = PIPELINE.includes(from);
  const toActive = PIPELINE.includes(to);

  // Active to active: either direction, skips allowed both ways.
  if (fromActive && toActive) {
    return PIPELINE.indexOf(to) > PIPELINE.indexOf(from) ? "Advance" : "StepBack";
  }

  // Active to terminal: Accepted needs an offer, the rest reach from anywhere.
  if (fromActive) return to !== "Accepted" || from === "Offer" ? "Terminal" : null;

  // Terminal to active is a reopen; terminal to terminal corrects the outcome,
  // and Accepted stays out of reach because it is earned from Offer alone.
  if (toActive) return "Reopen";

  return to === "Accepted" ? null : "Reclassify";
}

/** The API's own cap on a note, so the fake refuses what the real handler does. */
const NOTE_MAX_LENGTH = 2000;

// An hour, so nothing in the suite crosses the 60s refresh skew by accident. A
// spec that wants a rotation should ask for one rather than wait for one.
const ACCESS_TOKEN_MS = 60 * 60 * 1000;
const REFRESH_TOKEN_MS = 30 * 24 * 60 * 60 * 1000;

const DEFAULT_TIME_ZONE = "Etc/UTC";

interface Account {
  userId: string;
  email: string;
  password: string;
  timeZoneId: string;
  createdAt: string;
}

interface RefreshTokenRecord {
  userId: string;
  retired: boolean;
}

const accounts = new Map<string, Account>();
const accessTokens = new Map<string, string>();
const refreshTokens = new Map<string, RefreshTokenRecord>();

// Keyed by account so two specs running at once cannot read each other's rows,
// which is what lets the suite stay fully parallel against one process.
//
// Whole applications rather than the summaries the list reads: the detail screen
// wants the fields the summary leaves out, and deriving the summary from the
// application keeps one seed answering both reads.
const applications = new Map<string, ApplicationResponse[]>();

const customFields = new Map<string, CustomFieldResponse[]>();
const contacts = new Map<string, ContactResponse[]>();
const interviews = new Map<string, InterviewResponse[]>();

/**
 * The account's tier, Free unless a spec says otherwise.
 *
 * It decides what an absent custom-field bag means to the update below, which
 * is the one place on this screen where the same request does opposite things.
 */
const plans = new Map<string, PlanTier>();

/** Every batch of telemetry sent here, as it arrived. */
const telemetry: string[] = [];

/** The trace each of an account's calls belonged to, with the path it asked for. */
const traces = new Map<string, { path: string; traceparent: string | null }[]>();

/** What is wrong with the API, as far as one account's calls can tell. */
interface Outage {
  /** `unsafe` is its Redis being gone: reads work, keyed writes are refused. */
  mode: "down" | "slow" | "rate-limited" | "unsafe";
  /** How many calls it lasts for. */
  times: number;
  retryAfterSeconds: number;
}

const outages = new Map<string, Outage>();

const reminders = new Map<string, ReminderResponse[]>();
const reminderRules = new Map<string, ReminderRuleResponse>();

/** When a purchase moved the tier. A seeded tier has no such moment. */
const planChanges = new Map<string, string>();

/**
 * The last body a full replace actually sent, per account.
 *
 * Recorded because the assertion that matters is not what the screen shows
 * afterwards - it is that fourteen fields the user never touched went back out
 * carrying what they came in with.
 */
const lastUpdates = new Map<string, unknown>();

/** The same question for a round, whose replace clears its notes just as easily. */
const lastInterviewWrites = new Map<string, unknown>();

/** And for a contact, whose replace also carries two links nothing renders. */
const lastContactWrites = new Map<string, unknown>();

/**
 * The timeline carries no application id on the wire - the whole feed is read
 * under one application - so the association is the fake's to hold.
 */
interface StoredEntry {
  applicationId: string;
  entry: ActivityEntryResponse;
}

const activity = new Map<string, StoredEntry[]>();

/**
 * Every `Idempotency-Key` this account has sent, in order.
 *
 * Recorded rather than honoured: replaying a response is the real middleware's
 * job and no spec here needs one. What a spec does need is to see that a key went
 * out at all, and that a retry sent the same one.
 */
const idempotencyKeys = new Map<string, string[]>();

/**
 * Which calls answer 500 for this account, armed by a test seam.
 *
 * Keyed by account for the reason the cursor arming is: the suite runs its specs
 * in parallel against one process, and a single flag here is one another spec's
 * page load can spend first.
 */
const failingCalls = new Map<string, Set<FailableCall>>();

/**
 * A read stays armed; a write is spent on its first refusal.
 *
 * The reads are armed to assert what a panel shows while its read is down, which
 * has to survive however many times the page renders. A write is armed to assert
 * what the second attempt does - the retry that carries the same key, or the
 * refusal a user reads - and an arming that could never be got past would prove
 * only half of that.
 */
function isFailing(userId: string, call: FailableCall): boolean {
  const armed = failingCalls.get(userId);
  if (armed === undefined || !armed.has(call)) return false;

  if (!FAILING_READS.has(call)) armed.delete(call);
  return true;
}

/** Counted so a spec can assert the first page is not fetched twice. */
const listCalls = new Map<string, number>();

/**
 * What the read model would say, stated by the spec.
 *
 * Only the snapshot is worked out here, because it follows from the seeded rows.
 * Everything else comes from a history of events this process does not have.
 */
interface AnalyticsSeed {
  insights?: AnalyticsInsightsResponse;
  goal?: { target: number; applied: number; targetSince?: string };
  charts?: CustomFieldChartResponse[];
}

const analytics = new Map<string, AnalyticsSeed>();

/** Which analytics reads each account made, so a spec can assert one was not. */
const analyticsRequests = new Map<string, string[]>();

/** How many times each account's session has been rotated. */
const rotations = new Map<string, number>();

// Every account gets one on registration, as the real one does. A second only
// exists where a spec asked for it, which is what makes the switcher's "hidden
// until there is a choice" rule assertable from both sides.
const campaigns = new Map<string, CampaignResponse[]>();

/**
 * Armed by a test seam; spent by that account's next cursored read.
 *
 * Keyed by account for the same reason the rows are: the suite runs its specs in
 * parallel against one process, and a single flag here is a flag another spec's
 * "load more" can spend first. That failure only appears at some worker counts,
 * which is the worst kind.
 */
const expiredCursors = new Set<string>();

/**
 * Which stage-filtered list reads answer 500, per account.
 *
 * Separate from `failingCalls`, whose vocabulary is one entry per endpoint and so
 * cannot tell two reads of the same endpoint apart. The board makes five of them
 * and degrades each one on its own, and the assertion worth having is that one
 * broken column leaves the other three standing - which needs a seam that can
 * refuse exactly one.
 *
 * Armed rather than spent, like the other read armings: the page renders more than
 * once and the column has to still be down when it does.
 */
const failingStageReads = new Map<string, Set<string>>();

/** Whether this read is the one a spec armed, by the stages it asked for. */
function isFailingStageRead(userId: string, stages: string[]): boolean {
  const armed = failingStageReads.get(userId);
  if (armed === undefined) return false;

  // Every stage the read named has to be armed. A read of one stage matches the
  // arming for that stage; the closed count, which names four, matches only an
  // arming that covers all four.
  return stages.length > 0 && stages.every((stage) => armed.has(stage));
}

/** The Monday this week began on, in UTC, which is every seeded account's zone. */
function currentWeek(): string {
  const today = new Date();
  today.setUTCDate(today.getUTCDate() - ((today.getUTCDay() + 6) % 7));
  return today.toISOString().slice(0, 10);
}

function weeklyGoal(userId: string): WeeklyGoalResponse {
  const goal = analytics.get(userId)?.goal;

  // No target, no progress: the count on its own is a paid figure.
  return {
    target: goal?.target ?? null,
    applied: goal?.applied ?? null,
    weekStart: currentWeek(),
    targetSince: goal === undefined ? null : (goal.targetSince ?? currentWeek()),
  };
}

function emptyInsights(total: number): AnalyticsInsightsResponse {
  const none = total === 0 ? null : 0;

  return {
    firstApplied: null,
    stages: ["Applied", "Screening", "Interview", "Offer"].map((stage, index) => ({
      stage,
      reached: index === 0 ? total : 0,
      wentFurther: 0,
      stillThere: index === 0 ? total : 0,
      ended: [],
    })),
    funnel: { total, responded: 0, reachedScreening: 0, reachedInterview: 0, reachedOffer: 0 },
    rates: { response: none, interview: none, offer: none },
    timing: {
      medianDaysToFirstResponse: null,
      firstResponseSamples: 0,
      medianDaysToOffer: null,
      offerSamples: 0,
      timeInStage: [],
    },
    trend: [],
    breakdowns: { source: [], workMode: [] },
  };
}

function isTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat("en-GB", { timeZone: value });
    return value !== "";
  } catch {
    return false;
  }
}

/** Counted when read, the way the real query does. */
function withCount(userId: string, campaign: CampaignResponse): CampaignResponse {
  const applicationCount = (applications.get(userId) ?? []).filter(
    (application) => application.campaignId === campaign.id,
  ).length;

  return { ...campaign, applicationCount };
}

function aReminder(seed: Partial<ReminderResponse>): ReminderResponse {
  return {
    id: randomUUID(),
    kind: "FollowUp",
    dueAt: new Date().toISOString(),
    applicationId: randomUUID(),
    interviewId: null,
    subjectAt: null,
    subjectDate: null,
    dismissed: false,
    ...seed,
  };
}

function accountKey(email: string): string {
  return email.trim().toLowerCase();
}

function createAccount(email: string, password: string, timeZoneId: string | null): Account {
  const account: Account = {
    userId: randomUUID(),
    email,
    password,
    timeZoneId: timeZoneId ?? DEFAULT_TIME_ZONE,
    createdAt: new Date().toISOString(),
  };

  accounts.set(accountKey(email), account);

  // The real API creates a default campaign when an account registers, and the
  // switcher's whole behaviour turns on how many there are.
  campaigns.set(account.userId, [
    {
      id: randomUUID(),
      name: "Job search",
      isDefault: true,
      applicationCount: 0,
      createdAt: account.createdAt,
      updatedAt: null,
    },
  ]);

  return account;
}

function issueTokens(userId: string): AuthTokensResponse {
  const accessToken = randomUUID();
  const refreshToken = randomUUID();
  const now = Date.now();

  accessTokens.set(accessToken, userId);
  refreshTokens.set(refreshToken, { userId, retired: false });

  return {
    userId,
    accessToken,
    accessTokenExpiresAt: new Date(now + ACCESS_TOKEN_MS).toISOString(),
    refreshToken,
    refreshTokenExpiresAt: new Date(now + REFRESH_TOKEN_MS).toISOString(),
  };
}

function send(response: ServerResponse, status: number, body: unknown): void {
  if (body === undefined) {
    response.writeHead(status).end();
    return;
  }

  const payload = JSON.stringify(body);
  response.writeHead(status, {
    "content-type": "application/json",
    "content-length": Buffer.byteLength(payload),
  });
  response.end(payload);
}

/**
 * RFC 9457, carrying `code`. The client branches on that member and treats the
 * status as a floor, so a wrong status here is survivable and a wrong code is
 * not.
 */
function sendProblem(response: ServerResponse, status: number, code: string, detail: string): void {
  const payload = JSON.stringify({
    type: `https://jobspect.test/problems/${code}`,
    title: "Request failed",
    status,
    detail,
    code,
  });

  response.writeHead(status, {
    "content-type": "application/problem+json",
    "content-length": Buffer.byteLength(payload),
  });
  response.end(payload);
}

/**
 * A problem with no `code`, which is what a failure no endpoint named looks
 * like - an outage, a proxy, anything below the application. The client falls
 * back to the status family for these rather than guessing, and that fallback is
 * the thing worth exercising.
 */
function sendUncodedProblem(response: ServerResponse, status: number, detail: string): void {
  const payload = JSON.stringify({
    type: "about:blank",
    title: "Request failed",
    status,
    detail,
  });

  response.writeHead(status, {
    "content-type": "application/problem+json",
    "content-length": Buffer.byteLength(payload),
  });
  response.end(payload);
}

/**
 * The other 422 shape: field-keyed messages and no `code` at all.
 *
 * Kept apart from `sendProblem` because the client reads whichever member is
 * present, and a body carrying both would be one no real endpoint sends.
 */
function sendValidationProblem(response: ServerResponse, errors: Record<string, string[]>): void {
  const payload = JSON.stringify({
    type: "https://jobspect.test/problems/validation",
    title: "One or more validation errors occurred.",
    status: 422,
    errors,
  });

  response.writeHead(422, {
    "content-type": "application/problem+json",
    "content-length": Buffer.byteLength(payload),
  });
  response.end(payload);
}

async function readJson<T>(request: IncomingMessage): Promise<T | null> {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(chunk as Buffer);

  const raw = Buffer.concat(chunks).toString("utf8");
  if (raw === "") return null;

  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function bearerOf(request: IncomingMessage): string | null {
  const header = request.headers.authorization;
  if (header === undefined || !header.startsWith("Bearer ")) return null;
  return header.slice("Bearer ".length);
}

/** Whose request this is, or undefined for a token the fake has never issued. */
/** Before any refusal, so a retry shows the key of the attempt that failed. */
function recordIdempotencyKey(userId: string, request: IncomingMessage): void {
  const key = request.headers["idempotency-key"];
  if (typeof key !== "string") return;

  idempotencyKeys.set(userId, [...(idempotencyKeys.get(userId) ?? []), key]);
}

function callerId(request: IncomingMessage): string | undefined {
  const token = bearerOf(request);
  return token === null ? undefined : accessTokens.get(token);
}

/**
 * Fills in everything a spec did not care to state.
 *
 * A list spec is about columns, so it names the fields it asserts and lets the
 * rest be plausible - which keeps the interesting values visible in the spec
 * rather than buried in a full DTO literal.
 */
function anApplication(seed: Partial<ApplicationResponse>): ApplicationResponse {
  return {
    id: randomUUID(),
    campaignId: randomUUID(),
    companyId: null,
    companyName: null,
    stage: "Applied",
    role: "Engineer",
    compensation: null,
    location: null,
    workMode: null,
    postingUrl: null,
    source: null,
    appliedDate: "2026-08-01",
    applicationDeadline: null,
    offerDecisionDeadline: null,
    cvLabel: null,
    coverLetterLabel: null,
    customFields: {},
    createdAt: new Date().toISOString(),
    updatedAt: null,
    ...seed,
  };
}

/**
 * The campaign an application opens in when the request names none.
 *
 * The real handler resolves the account's default, and every account is
 * provisioned one at registration - so an account with no campaigns at all is an
 * invariant breach rather than something a client can cause.
 */
function defaultCampaignId(userId: string): string {
  const owned = campaigns.get(userId) ?? [];
  const fallback = owned.find((campaign) => campaign.isDefault) ?? owned[0];

  return fallback?.id ?? randomUUID();
}

/**
 * The three ways the real handler refuses a full replace, implemented rather
 * than armed by a seam.
 *
 * Each is a rule about the request the client just built, so a spec that asserts
 * the refusal is asserting the client got the rule wrong - which is what these
 * are worth testing. An arming seam would only prove the form can render an
 * error somebody handed it.
 */
function refuseUpdate(
  userId: string,
  stored: ApplicationResponse,
  body: UpdateApplicationRequest,
): ((response: ServerResponse) => void) | null {
  if (body.role === null || body.role.trim() === "") {
    return (response) => sendValidationProblem(response, { role: ["A role is required."] });
  }

  if (body.appliedDate === null || body.appliedDate === "") {
    return (response) =>
      sendValidationProblem(response, { appliedDate: ["An applied date is required."] });
  }

  // Compared against what is stored, so what it refuses is the change rather
  // than the value: an application keeps the deadline it was given after it
  // leaves Offer, and a full replace sends that back every time.
  if (
    body.offerDecisionDeadline !== null &&
    body.offerDecisionDeadline !== stored.offerDecisionDeadline &&
    stored.stage !== "Offer"
  ) {
    return (response) =>
      sendProblem(
        response,
        422,
        "application.offer_deadline_requires_offer",
        "An offer decision deadline can only be set while the application is at Offer.",
      );
  }

  if (body.customFields !== null && (plans.get(userId) ?? "Free") !== "Pro") {
    return (response) =>
      sendProblem(response, 403, "custom_field.not_entitled", "Custom fields are part of Pro.");
  }

  return null;
}

/** The replace itself. Every field, because that is what a replace means. */
function applyUpdate(
  stored: ApplicationResponse,
  body: UpdateApplicationRequest,
  definitions: CustomFieldResponse[],
): void {
  stored.role = body.role!;
  stored.campaignId = body.campaignId ?? stored.campaignId;

  if (body.companyName !== null && body.companyName !== "") {
    // Resolve-or-create, near enough: a name the client sends on its own always
    // means "this company, whatever its id".
    stored.companyId = randomUUID();
    stored.companyName = body.companyName;
  } else if (body.companyId === null) {
    stored.companyId = null;
    stored.companyName = null;
  }

  stored.compensation =
    body.compensation === null
      ? null
      : { ...body.compensation, currency: body.compensation.currency ?? "EUR" };
  stored.location = body.location;
  stored.workMode = body.workMode as ApplicationResponse["workMode"];
  stored.postingUrl = body.postingUrl;
  stored.source = body.source;
  stored.appliedDate = body.appliedDate!;
  stored.applicationDeadline = body.applicationDeadline;
  stored.offerDecisionDeadline = body.offerDecisionDeadline;
  stored.cvLabel = body.cvLabel;
  stored.coverLetterLabel = body.coverLetterLabel;

  // Null retains. Otherwise it replaces, except that what an archived field holds
  // stays: no client can offer an input for one.
  if (body.customFields !== null) {
    const kept = Object.entries(stored.customFields).filter(([id]) =>
      definitions.some((definition) => definition.id === id && definition.isArchived),
    );
    stored.customFields = { ...Object.fromEntries(kept), ...body.customFields };
  }

  stored.updatedAt = new Date().toISOString();
}

/**
 * The list's read model, which is the detail's minus the fields only it shows.
 *
 * Written out rather than destructured down to it, so the compiler names any
 * column the summary grows instead of a spread quietly forwarding it.
 */
function toSummary(
  userId: string,
  application: ApplicationResponse,
  shownFields: string[],
): ApplicationSummaryResponse {
  const next = nextInterviewOf(userId, application);
  const last = lastInterviewOf(userId, application);

  return {
    id: application.id,
    campaignId: application.campaignId,
    companyId: application.companyId,
    companyName: application.companyName,
    stage: application.stage,
    pipelineStage: pipelineStageOf(userId, application),
    role: application.role,
    compensation: application.compensation,
    location: application.location,
    workMode: application.workMode,
    source: application.source,
    appliedDate: application.appliedDate,
    applicationDeadline: application.applicationDeadline,
    offerDecisionDeadline: application.offerDecisionDeadline,
    nextInterview: next === null ? null : { scheduledAt: next.scheduledAt, type: next.type },
    lastInterview: last === null ? null : { scheduledAt: last.scheduledAt, type: last.type },
    customFields: Object.fromEntries(
      Object.entries(application.customFields).filter(([id]) => shownFields.includes(id)),
    ),
    createdAt: application.createdAt,
    updatedAt: application.updatedAt,
  };
}

/**
 * How far along the pipeline it is, or was when it closed.
 *
 * Read off the last move that closed it, as the real one is. A spec may seed a
 * closed application without saying how it got there, and then it is as if it went
 * the shortest way.
 */
function pipelineStageOf(userId: string, { id, stage }: ApplicationResponse): StageName {
  if (PIPELINE.includes(stage)) return stage;

  const closing = (activity.get(userId) ?? []).findLast(
    ({ applicationId, entry }) => applicationId === id && entry.transitionKind === "Terminal",
  );

  return closing?.entry.fromStage ?? (stage === "Accepted" ? "Offer" : "Applied");
}

/**
 * The move, and its own line of history, which is what the detail screen has to refetch to
 * stay truthful.
 */
function applyMove(
  userId: string,
  application: ApplicationResponse,
  stage: StageName,
  kind: TransitionKind,
): void {
  const from = application.stage;
  application.stage = stage;
  application.updatedAt = new Date().toISOString();

  activity.set(userId, [
    ...(activity.get(userId) ?? []),
    {
      applicationId: application.id,
      entry: anActivityEntry({
        kind: "StageChanged",
        fromStage: from,
        toStage: stage,
        transitionKind: kind,
      }),
    },
  ]);
}

/** The soonest round still pending and still ahead, on an application that is open. */
function nextInterviewOf(
  userId: string,
  { id, stage }: ApplicationResponse,
): InterviewResponse | null {
  if (!PIPELINE.includes(stage)) return null;

  const ahead = (interviews.get(userId) ?? [])
    .filter(({ applicationId, outcome }) => applicationId === id && outcome === "Pending")
    .filter(({ scheduledAt }) => Date.parse(scheduledAt) >= Date.now())
    .sort((a, b) => Date.parse(a.scheduledAt) - Date.parse(b.scheduledAt));

  return ahead[0] ?? null;
}

/**
 * The last round that was not cancelled, while it has been, has no result, and the
 * application is where it was at the time.
 */
function lastInterviewOf(
  userId: string,
  { id, stage }: ApplicationResponse,
): InterviewResponse | null {
  if (!PIPELINE.includes(stage)) return null;

  const latest = (interviews.get(userId) ?? [])
    .filter(({ applicationId, outcome }) => applicationId === id && outcome !== "Cancelled")
    .sort((a, b) => Date.parse(a.scheduledAt) - Date.parse(b.scheduledAt))
    .at(-1);
  if (latest === undefined || latest.outcome !== "Pending") return null;

  const at = Date.parse(latest.scheduledAt);
  if (at >= Date.now()) return null;

  const moved = (activity.get(userId) ?? []).find(
    ({ applicationId, entry }) =>
      applicationId === id && entry.kind === "StageChanged" && Date.parse(entry.occurredAt) > at,
  );

  return (moved?.entry.fromStage ?? stage) === stage ? latest : null;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * When the next thing with a date on it falls, or null when nothing is ahead.
 *
 * A date is over at the end of its day, and the day is UTC's here, which is the zone
 * every spec about this order runs in.
 */
function nextAtOf(userId: string, application: ApplicationResponse): number | null {
  const interview = nextInterviewOf(userId, application);
  const due =
    application.stage === "Applied"
      ? application.applicationDeadline
      : application.stage === "Offer"
        ? application.offerDecisionDeadline
        : null;
  const endsAt = due === null ? null : Date.parse(`${due}T00:00:00Z`) + DAY_MS;

  const ahead = [
    ...(interview === null ? [] : [Date.parse(interview.scheduledAt)]),
    ...(endsAt !== null && endsAt > Date.now() ? [endsAt] : []),
  ];

  if (ahead.length > 0) return Math.min(...ahead);

  // Gone, and an offer still owes an answer.
  if (application.stage === "Offer" && endsAt !== null) return endsAt;

  // Gone as well, and for a week there is a result to write down.
  const last = lastInterviewOf(userId, application);
  const today = Math.floor(Date.now() / DAY_MS) * DAY_MS;

  return last !== null && Date.parse(last.scheduledAt) >= today - 7 * DAY_MS
    ? Date.parse(last.scheduledAt)
    : null;
}

function aCustomField(seed: Partial<CustomFieldResponse>): CustomFieldResponse {
  return {
    id: randomUUID(),
    label: "Field",
    type: "Text",
    options: [],
    isArchived: false,
    createdAt: new Date().toISOString(),
    updatedAt: null,
    ...seed,
  };
}

function aContact(applicationId: string, seed: Partial<ContactResponse>): ContactResponse {
  return {
    id: randomUUID(),
    applicationId,
    companyId: null,
    name: "Contact",
    role: null,
    email: null,
    phone: null,
    notes: null,
    createdAt: new Date().toISOString(),
    updatedAt: null,
    ...seed,
  };
}

function anActivityEntry(seed: Partial<ActivityEntryResponse>): ActivityEntryResponse {
  return {
    id: randomUUID(),
    kind: "Note",
    occurredAt: new Date().toISOString(),
    fromStage: null,
    toStage: null,
    transitionKind: null,
    note: null,
    ...seed,
  };
}

const INTERVIEW_TYPES = ["PhoneScreen", "Technical", "HrInterview", "Onsite", "Other"];
const INTERVIEW_FORMATS = ["Remote", "Onsite", "Phone"];
const INTERVIEW_OUTCOMES = ["Pending", "Passed", "Failed", "Cancelled"];

/**
 * The shape rules the real handlers apply to a round, implemented rather than
 * armed by a seam - the same argument `refuseUpdate` records.
 *
 * Every field is checked before answering, because the real one collects its
 * complaints into a single dictionary and a form that renders only the first
 * would look right against a fake that sent only the first.
 *
 * The outcome is the update slice's alone: scheduling has no such field, since a
 * new round is always pending.
 */
const CONTACT_ROLES = ["Recruiter", "HiringManager", "Interviewer", "Referral", "Other"];

/**
 * The shape rules the real handlers apply to a contact, implemented rather than
 * armed - the same argument `refuseUpdate` and `refuseInterviewWrite` record.
 *
 * The email and phone checks are the real ones: shape, not deliverability. A
 * client that restated either would refuse values the API accepts, so the fake
 * has to answer them for a spec to prove the client does not.
 */
function refuseContactWrite(
  body: CreateContactRequest | UpdateContactRequest,
): Record<string, string[]> | null {
  const errors: Record<string, string[]> = {};

  // Keyed to applicationId, as the real validator keys it: one of the two links
  // has to be there and this is the one a client can do something about.
  if (body.applicationId === null && body.companyId === null) {
    errors.applicationId = ["A contact must be linked to an application, a company, or both."];
  }

  if (body.name === null || body.name.trim() === "") {
    errors.name = ["A name is required."];
  }

  if (body.role !== null && !CONTACT_ROLES.includes(body.role)) {
    errors.role = [
      "The role must be one of Recruiter, HiringManager, Interviewer, Referral or Other.",
    ];
  }

  // One @ with something either side and no spaces, which is all the API claims
  // to check - it never sends mail.
  if (body.email !== null && body.email !== "" && !/^[^\s@]+@[^\s@]+$/.test(body.email)) {
    errors.email = ["The email address is not valid."];
  }

  // Digits and the usual separators, at least three digits. Kept loose on
  // purpose: the API stores the number, it does not dial it.
  if (
    body.phone !== null &&
    body.phone !== "" &&
    (!/^[\d+\-().\s]+$/.test(body.phone) || (body.phone.match(/\d/g) ?? []).length < 3)
  ) {
    errors.phone = ["The phone number is not valid."];
  }

  if ((body.notes?.length ?? 0) > NOTE_MAX_LENGTH) {
    errors.notes = [`The notes must be ${String(NOTE_MAX_LENGTH)} characters or fewer.`];
  }

  return Object.keys(errors).length === 0 ? null : errors;
}

function refuseInterviewWrite(
  body: CreateInterviewRequest | UpdateInterviewRequest,
  outcome: string | null | undefined,
): Record<string, string[]> | null {
  const errors: Record<string, string[]> = {};

  if (body.scheduledAt === null || body.scheduledAt === "") {
    errors.scheduledAt = ["A scheduled time is required."];
  }

  if (body.type === null || !INTERVIEW_TYPES.includes(body.type)) {
    errors.type = ["The type must be one of PhoneScreen, Technical, HrInterview, Onsite or Other."];
  }

  if (body.format === null || !INTERVIEW_FORMATS.includes(body.format)) {
    errors.format = ["The format must be one of Remote, Onsite or Phone."];
  }

  if (outcome !== undefined && (outcome === null || !INTERVIEW_OUTCOMES.includes(outcome))) {
    errors.outcome = ["The outcome must be one of Pending, Passed, Failed or Cancelled."];
  }

  if ((body.notes?.length ?? 0) > NOTE_MAX_LENGTH) {
    errors.notes = [`The notes must be ${String(NOTE_MAX_LENGTH)} characters or fewer.`];
  }

  return Object.keys(errors).length === 0 ? null : errors;
}

function anInterview(applicationId: string, seed: Partial<InterviewResponse>): InterviewResponse {
  return {
    id: randomUUID(),
    applicationId,
    scheduledAt: "2026-08-20T09:00:00Z",
    type: "PhoneScreen",
    format: "Remote",
    outcome: "Pending",
    notes: null,
    createdAt: new Date().toISOString(),
    updatedAt: null,
    ...seed,
  };
}

/** The tag the cursor carries, so a walk cannot survive a change of order. */
function sortTag(sortBy: string, descending: boolean): string {
  return `${sortBy}:${descending ? "desc" : "asc"}`;
}

function encodeCursor(sort: string, offset: number): string {
  return Buffer.from(`${sort}:${String(offset)}`).toString("base64url");
}

function decodeCursor(cursor: string): { sort: string; offset: number } | null {
  const decoded = Buffer.from(cursor, "base64url").toString("utf8");
  const separator = decoded.lastIndexOf(":");
  const offset = Number(decoded.slice(separator + 1));

  if (separator === -1 || !Number.isInteger(offset)) return null;

  return { sort: decoded.slice(0, separator), offset };
}

/** Unanswered last whichever way the answers run. */
function compareAnswers(
  a: unknown,
  b: unknown,
  descending: boolean,
  // A choice goes by its place among these, and after them once it has been withdrawn.
  options: string[] | null,
): number {
  if (a === undefined || b === undefined) return Number(a === undefined) - Number(b === undefined);

  const placeOf = (answer: unknown) => {
    const place = options?.indexOf(String(answer)) ?? -1;
    return place === -1 ? (options?.length ?? 0) : place;
  };
  const order =
    options !== null
      ? placeOf(a) - placeOf(b)
      : typeof a === "number" && typeof b === "number"
        ? a - b
        : String(a).localeCompare(String(b));
  return descending ? -order : order;
}

/** Nothing ahead last whichever way the dates run, and level rows newest applied first. */
function compareByNextDate(
  userId: string,
  a: ApplicationResponse,
  b: ApplicationResponse,
  descending: boolean,
): number {
  const left = nextAtOf(userId, a);
  const right = nextAtOf(userId, b);

  if (left !== right) {
    if (left === null) return 1;
    if (right === null) return -1;
    return descending ? right - left : left - right;
  }

  // Open before closed, which is only ever a question where neither has a date.
  const closed = Number(!PIPELINE.includes(a.stage)) - Number(!PIPELINE.includes(b.stage));
  if (closed !== 0) return closed;

  if (a.appliedDate !== b.appliedDate) return a.appliedDate < b.appliedDate ? 1 : -1;
  return a.id < b.id ? 1 : -1;
}

function compareApplications(
  a: ApplicationResponse,
  b: ApplicationResponse,
  sortBy: string,
  descending: boolean,
): number {
  const left = sortBy === "applicationDeadline" ? a.applicationDeadline : a.appliedDate;
  const right = sortBy === "applicationDeadline" ? b.applicationDeadline : b.appliedDate;

  // Nulls last whichever way the sort runs, which is what the real query does:
  // an application with no deadline has not got a late one.
  if (left === null && right === null) return a.id < b.id ? -1 : 1;
  if (left === null) return 1;
  if (right === null) return -1;

  if (left === right) return a.id < b.id ? -1 : 1;
  return (left < right ? -1 : 1) * (descending ? -1 : 1);
}

function accountById(userId: string): Account | undefined {
  for (const account of accounts.values()) {
    if (account.userId === userId) return account;
  }
  return undefined;
}

const server = createServer((request, response) => {
  void route(request, response).catch((cause: unknown) => {
    console.error("The fake API threw.", cause);
    sendProblem(response, 500, "internal", "The fake API threw.");
  });
});

async function route(request: IncomingMessage, response: ServerResponse): Promise<void> {
  const { method = "GET", url = "/" } = request;
  const path = new URL(url, "http://fake-api.test").pathname;

  if (method === "GET" && path === "/__health") {
    send(response, 200, { status: "ok" });
    return;
  }

  if (method === "POST" && path.startsWith("/otlp/")) {
    telemetry.push(JSON.stringify(await readJson<unknown>(request)));
    send(response, 200, {});
    return;
  }

  // Searched here rather than handed over: it is megabytes by the end of a run,
  // and a spec waiting for something asks again and again.
  if (method === "POST" && path === "/__test/telemetry") {
    const body = await readJson<{ inTrace: string | null; needles: string[] }>(request);
    const trace = body?.inTrace ?? null;
    const searched = (
      trace === null ? telemetry : telemetry.filter((batch) => batch.includes(trace))
    ).map((batch) => batch.toLowerCase());

    send(response, 200, {
      found: (body?.needles ?? []).filter((needle) =>
        searched.some((batch) => batch.includes(needle.toLowerCase())),
      ),
    });
    return;
  }

  if (method === "GET" && path === "/__test/traces") {
    const email = new URL(url, "http://fake-api.test").searchParams.get("email") ?? "";
    const account = accounts.get(accountKey(email));

    send(response, 200, {
      calls: account === undefined ? [] : (traces.get(account.userId) ?? []),
    });
    return;
  }

  const caller = callerId(request);
  if (caller !== undefined) {
    const traceparent = request.headers.traceparent;
    traces.set(caller, [
      ...(traces.get(caller) ?? []),
      { path, traceparent: typeof traceparent === "string" ? traceparent : null },
    ]);
  }

  if (method === "POST" && path === "/__test/outage") {
    const body = await readJson<{ email: string; outage: Partial<Outage> | null }>(request);
    const account = accounts.get(accountKey(body?.email ?? ""));

    if (body === null || account === undefined) {
      sendProblem(response, 404, "account.not_found", "Name the account to break the API for.");
      return;
    }

    if (body.outage === null) outages.delete(account.userId);
    else {
      outages.set(account.userId, {
        mode: "down",
        times: Infinity,
        retryAfterSeconds: 1,
        ...body.outage,
      });
    }
    send(response, 204, undefined);
    return;
  }

  // Ends every session the account has, as replaying a refresh token does.
  if (method === "POST" && path === "/__test/revoke") {
    const body = await readJson<{ email: string }>(request);
    const userId = accounts.get(accountKey(body?.email ?? ""))?.userId;

    for (const [token, owner] of accessTokens) if (owner === userId) accessTokens.delete(token);
    for (const record of refreshTokens.values()) {
      if (record.userId === userId) record.retired = true;
    }
    send(response, 204, undefined);
    return;
  }

  const outage = caller === undefined ? undefined : outages.get(caller);
  if (outage !== undefined && outage.times > 0) {
    outage.times -= 1;

    if (outage.mode === "down") {
      request.socket.destroy();
      return;
    }

    if (outage.mode === "rate-limited") {
      response.setHeader("retry-after", String(outage.retryAfterSeconds));
      sendUncodedProblem(response, 429, "Too many requests.");
      return;
    }

    if (outage.mode === "unsafe" && request.headers["idempotency-key"] !== undefined) {
      sendProblem(response, 503, "idempotency.unavailable", "The replay cache is unreachable.");
      return;
    }

    if (outage.mode === "slow") await new Promise((resolve) => setTimeout(resolve, 2_500));
  }

  // Seeds an account without driving the register form, so a spec about signing
  // in is not also a spec about signing up.
  if (method === "POST" && path === "/__test/accounts") {
    const body = await readJson<{
      email: string;
      password: string;
      // Named by a spec that asserts an instant renders in the account's zone
      // rather than the runner's; every other spec leaves it to the default.
      timeZoneId?: string;
    }>(request);

    if (body === null || accounts.has(accountKey(body.email))) {
      sendProblem(response, 409, "registration.email_taken", "That account already exists.");
      return;
    }

    const account = createAccount(body.email, body.password, body.timeZoneId ?? null);
    send(response, 201, { userId: account.userId });
    return;
  }

  // Seeds a list for an account that already exists, so a spec about the table
  // is not also a spec about creating applications - which has no write endpoint
  // on this client yet anyway.
  if (method === "POST" && path === "/__test/applications") {
    const body = await readJson<{
      email: string;
      // The last two are about an application and not on it: the stage a closed one
      // was closed from, and the rounds it has.
      applications: (Partial<ApplicationResponse> & {
        closedFrom?: StageName;
        rounds?: Partial<InterviewResponse>[];
      })[];
    }>(request);
    const account = accounts.get(accountKey(body?.email ?? ""));

    if (body === undefined || body === null || account === undefined) {
      sendProblem(response, 404, "account.not_found", "Seed an account before its applications.");
      return;
    }

    const { userId } = account;
    const seeded = body.applications.map(({ closedFrom, rounds = [], ...seed }) => {
      const application = anApplication(seed);

      if (closedFrom !== undefined) {
        const entry = anActivityEntry({
          kind: "StageChanged",
          fromStage: closedFrom,
          toStage: application.stage,
          transitionKind: "Terminal",
        });
        activity.set(userId, [
          ...(activity.get(userId) ?? []),
          { applicationId: application.id, entry },
        ]);
      }

      interviews.set(userId, [
        ...(interviews.get(userId) ?? []),
        ...rounds.map((round) => anInterview(application.id, round)),
      ]);

      return application;
    });

    applications.set(userId, seeded);
    send(response, 201, { count: body.applications.length });
    return;
  }

  // The account's field definitions. A spec names their ids so it can key
  // answers to them in the application seed; the fake fills in the rest.
  if (method === "POST" && path === "/__test/custom-fields") {
    const body = await readJson<{ email: string; fields: Partial<CustomFieldResponse>[] }>(request);
    const account = accounts.get(accountKey(body?.email ?? ""));

    if (body === null || account === undefined) {
      sendProblem(response, 404, "account.not_found", "Seed an account before its custom fields.");
      return;
    }

    customFields.set(account.userId, body.fields.map(aCustomField));
    send(response, 201, { count: body.fields.length });
    return;
  }

  if (method === "POST" && path === "/__test/contacts") {
    const body = await readJson<{
      email: string;
      applicationId: string;
      contacts: Partial<ContactResponse>[];
    }>(request);
    const account = accounts.get(accountKey(body?.email ?? ""));

    if (body === null || account === undefined) {
      sendProblem(response, 404, "account.not_found", "Seed an account before its contacts.");
      return;
    }

    contacts.set(
      account.userId,
      body.contacts.map((seed) => aContact(body.applicationId, seed)),
    );
    send(response, 201, { count: body.contacts.length });
    return;
  }

  if (method === "POST" && path === "/__test/interviews") {
    const body = await readJson<{
      email: string;
      applicationId: string;
      interviews: Partial<InterviewResponse>[];
    }>(request);
    const account = accounts.get(accountKey(body?.email ?? ""));

    if (body === null || account === undefined) {
      sendProblem(response, 404, "account.not_found", "Seed an account before its interviews.");
      return;
    }

    interviews.set(
      account.userId,
      body.interviews.map((seed) => anInterview(body.applicationId, seed)),
    );
    send(response, 201, { count: body.interviews.length });
    return;
  }

  // Makes one of the detail screen's calls fail, so a panel that degrades can be
  // told apart from a page that does not, and a retried write from a first
  // attempt. See `isFailing` for which of them stay armed.
  if (method === "POST" && path === "/__test/fail-calls") {
    const body = await readJson<{ email: string; calls: FailableCall[] }>(request);
    const account = accounts.get(accountKey(body?.email ?? ""));

    if (body === null || account === undefined) {
      sendProblem(response, 404, "account.not_found", "Name the account to fail calls for.");
      return;
    }

    failingCalls.set(account.userId, new Set(body.calls));
    send(response, 204, undefined);
    return;
  }

  // Fails the list read for named stages, which is how a board spec takes down
  // one column and leaves the rest of the screen standing.
  if (method === "POST" && path === "/__test/fail-stage-reads") {
    const body = await readJson<{ email: string; stages: string[] }>(request);
    const account = accounts.get(accountKey(body?.email ?? ""));

    if (body === null || account === undefined) {
      sendProblem(response, 404, "account.not_found", "Name the account to fail stage reads for.");
      return;
    }

    failingStageReads.set(account.userId, new Set(body.stages));
    send(response, 204, undefined);
    return;
  }

  // Seeds a timeline. The API writes a Created entry with every application, so
  // a spec that wants history states it here rather than driving transitions
  // this client cannot make yet.
  if (method === "POST" && path === "/__test/activity") {
    const body = await readJson<{
      email: string;
      applicationId: string;
      entries: Partial<ActivityEntryResponse>[];
    }>(request);
    const account = accounts.get(accountKey(body?.email ?? ""));

    if (body === null || account === undefined) {
      sendProblem(response, 404, "account.not_found", "Seed an account before its activity.");
      return;
    }

    activity.set(
      account.userId,
      body.entries.map((seed) => ({
        applicationId: body.applicationId,
        entry: anActivityEntry(seed),
      })),
    );
    send(response, 201, { count: body.entries.length });
    return;
  }

  // Every idempotency key this account has sent, in order.
  if (method === "GET" && path === "/__test/idempotency-keys") {
    const email = new URL(url, "http://fake-api.test").searchParams.get("email") ?? "";
    const account = accounts.get(accountKey(email));

    send(response, 200, {
      keys: account === undefined ? [] : (idempotencyKeys.get(account.userId) ?? []),
    });
    return;
  }

  // Forces the next cursored read to answer as a stale cursor. The real API
  // reaches that state when the order changes under a walk in flight, which no
  // client can be made to do on purpose - so the state is what gets seeded here
  // rather than the route to it.
  if (method === "POST" && path === "/__test/expire-cursors") {
    const body = await readJson<{ email: string }>(request);
    const account = accounts.get(accountKey(body?.email ?? ""));

    if (account === undefined) {
      sendProblem(response, 404, "account.not_found", "Name the account to expire cursors for.");
      return;
    }

    expiredCursors.add(account.userId);
    send(response, 204, undefined);
    return;
  }

  // How many times the client actually asked. The assertion it exists for is
  // that a server-rendered first page is not fetched a second time on mount.
  if (method === "GET" && path === "/__test/application-requests") {
    const email = new URL(url, "http://fake-api.test").searchParams.get("email") ?? "";
    const account = accounts.get(accountKey(email));

    send(response, 200, {
      count: account === undefined ? 0 : (listCalls.get(account.userId) ?? 0),
    });
    return;
  }

  if (method === "POST" && path === "/__test/analytics") {
    const body = await readJson<{ email: string } & AnalyticsSeed>(request);
    const account = accounts.get(accountKey(body?.email ?? ""));

    if (body === null || account === undefined) {
      sendProblem(response, 404, "account.not_found", "Seed an account before its analytics.");
      return;
    }

    const { insights, goal, charts } = body;
    analytics.set(account.userId, { insights, goal, charts });
    send(response, 204, undefined);
    return;
  }

  if (method === "GET" && path === "/__test/analytics-requests") {
    const email = new URL(url, "http://fake-api.test").searchParams.get("email") ?? "";
    const account = accounts.get(accountKey(email));

    send(response, 200, {
      paths: account === undefined ? [] : (analyticsRequests.get(account.userId) ?? []),
    });
    return;
  }

  // How many times this account's tokens were exchanged. A page that needed one
  // looks exactly like a page that did not, so nothing on screen can say.
  if (method === "GET" && path === "/__test/rotations") {
    const email = new URL(url, "http://fake-api.test").searchParams.get("email") ?? "";
    const account = accounts.get(accountKey(email));

    send(response, 200, {
      count: account === undefined ? 0 : (rotations.get(account.userId) ?? 0),
    });
    return;
  }

  // Adds a second campaign, which is the only way the switcher appears.
  if (method === "POST" && path === "/__test/campaigns") {
    const body = await readJson<{ email: string; name: string }>(request);
    const account = accounts.get(accountKey(body?.email ?? ""));

    if (body === null || account === undefined) {
      sendProblem(response, 404, "account.not_found", "Seed an account before its campaigns.");
      return;
    }

    const campaign: CampaignResponse = {
      id: randomUUID(),
      name: body.name,
      isDefault: false,
      applicationCount: 0,
      createdAt: new Date().toISOString(),
      updatedAt: null,
    };

    campaigns.set(account.userId, [...(campaigns.get(account.userId) ?? []), campaign]);
    send(response, 201, { id: campaign.id });
    return;
  }

  if (method === "GET" && path === "/api/v1/campaigns") {
    const token = bearerOf(request);
    const userId = token === null ? undefined : accessTokens.get(token);

    if (userId === undefined) {
      response.writeHead(401).end();
      return;
    }

    send(
      response,
      200,
      (campaigns.get(userId) ?? []).map((campaign) => withCount(userId, campaign)),
    );
    return;
  }

  if (method === "POST" && path === "/__test/reminders") {
    const body = await readJson<{ email: string; reminders: Partial<ReminderResponse>[] }>(request);
    const account = accounts.get(accountKey(body?.email ?? ""));

    if (body === null || account === undefined) {
      sendProblem(response, 404, "account.not_found", "Seed an account before its reminders.");
      return;
    }

    reminders.set(account.userId, body.reminders.map(aReminder));
    send(response, 201, { count: body.reminders.length });
    return;
  }

  if (path.startsWith("/api/v1/reminders")) {
    const userId = callerId(request);
    if (userId === undefined) {
      response.writeHead(401).end();
      return;
    }

    const held = reminders.get(userId) ?? [];

    if (method === "GET" && path === "/api/v1/reminders/unread-count") {
      send(response, 200, {
        count: held.filter(({ dismissed }) => !dismissed).length,
      } satisfies UnreadCountResponse);
      return;
    }

    if (method === "GET" && path === "/api/v1/reminders") {
      if (isFailing(userId, "reminders")) {
        sendProblem(response, 500, "internal", "The reminders read is armed to fail.");
        return;
      }

      const query = new URL(url, "http://fake-api.test").searchParams;
      const offset = Number(query.get("cursor") ?? 0);
      const next = offset + Number(query.get("limit") ?? 25);
      const newestFirst = held.toSorted((a, b) => b.dueAt.localeCompare(a.dueAt));

      send(response, 200, {
        items: newestFirst.slice(offset, next),
        nextCursor: next < held.length ? String(next) : null,
      } satisfies ReminderPage);
      return;
    }

    const dismissMatch = DISMISS_PATH.exec(path);
    if (method === "POST" && dismissMatch !== null) {
      if (isFailing(userId, "dismiss")) {
        sendProblem(response, 500, "internal", "The dismissal is armed to fail.");
        return;
      }

      const target = held.find(({ id }) => id === dismissMatch[1]);
      if (target === undefined) {
        sendProblem(response, 404, "reminder.not_found", "No reminder with that id exists.");
        return;
      }

      target.dismissed = true;
      send(response, 200, target);
      return;
    }
  }

  if (path === "/api/v1/reminder-rule") {
    const userId = callerId(request);
    if (userId === undefined) {
      response.writeHead(401).end();
      return;
    }

    const rule = reminderRules.get(userId);

    if (method === "PUT") {
      if (plans.get(userId) !== "Pro") {
        sendUncodedProblem(response, 403, "Forbidden.");
        return;
      }

      const days = (await readJson<SetReminderRuleRequest>(request))?.daysAfterApplied ?? 0;
      if (days < 1 || days > 90) {
        sendValidationProblem(response, {
          daysAfterApplied: [
            "The number of days must be between 1 and 90. Delete the rule to stop following up automatically.",
          ],
        });
        return;
      }

      const now = new Date().toISOString();
      const saved: ReminderRuleResponse = {
        id: rule?.id ?? randomUUID(),
        daysAfterApplied: days,
        createdAt: rule?.createdAt ?? now,
        updatedAt: now,
      };
      reminderRules.set(userId, saved);
      send(response, 200, saved);
      return;
    }

    if (method === "DELETE" && isFailing(userId, "clear-rule")) {
      sendProblem(response, 500, "internal", "Clearing the rule is armed to fail.");
      return;
    }

    if (rule === undefined) {
      sendProblem(
        response,
        404,
        "reminder_rule.not_found",
        "No follow-up rule is configured for this account.",
      );
      return;
    }

    if (method === "DELETE") {
      reminderRules.delete(userId);
      response.writeHead(204).end();
      return;
    }

    send(response, 200, rule);
    return;
  }

  const campaignMatch = CAMPAIGN_PATH.exec(path);
  if (method !== "GET" && (campaignMatch !== null || path === "/api/v1/campaigns")) {
    const userId = callerId(request);
    if (userId === undefined) {
      response.writeHead(401).end();
      return;
    }

    const held = campaigns.get(userId) ?? [];

    if (method === "DELETE") {
      if (isFailing(userId, "delete-campaign")) {
        sendProblem(response, 500, "internal", "Deleting a campaign is armed to fail.");
        return;
      }

      const target = held.find(({ id }) => id === campaignMatch?.[1]);
      if (target === undefined) {
        sendProblem(response, 404, "campaign.not_found", "No campaign with that id exists.");
        return;
      }

      if (target.isDefault) {
        sendProblem(
          response,
          409,
          "campaign.default_not_deletable",
          "The default campaign cannot be deleted. Rename it, or delete the others.",
        );
        return;
      }

      for (const application of applications.get(userId) ?? []) {
        if (application.campaignId === target.id) {
          application.campaignId = defaultCampaignId(userId);
        }
      }
      campaigns.set(
        userId,
        held.filter((campaign) => campaign !== target),
      );
      response.writeHead(204).end();
      return;
    }

    // Opening another is the paid act, and the policy refuses it with no code.
    if (method === "POST" && plans.get(userId) !== "Pro") {
      sendUncodedProblem(response, 403, "Forbidden.");
      return;
    }

    const body = await readJson<CreateCampaignRequest | UpdateCampaignRequest>(request);
    const name = body?.name?.trim() ?? "";

    if (name === "") {
      sendValidationProblem(response, { name: ["A name is required."] });
      return;
    }

    const target = held.find(({ id }) => id === campaignMatch?.[1]);
    if (method === "PUT" && target === undefined) {
      sendProblem(response, 404, "campaign.not_found", "No campaign with that id exists.");
      return;
    }

    if (held.some((campaign) => campaign !== target && campaign.name === name)) {
      sendProblem(
        response,
        409,
        "campaign.name_taken",
        `A campaign named '${name}' already exists.`,
      );
      return;
    }

    if (target !== undefined) {
      target.name = name;
      target.updatedAt = new Date().toISOString();
      send(response, 200, withCount(userId, target));
      return;
    }

    recordIdempotencyKey(userId, request);
    const created: CampaignResponse = {
      id: randomUUID(),
      name,
      isDefault: false,
      applicationCount: 0,
      createdAt: new Date().toISOString(),
      updatedAt: null,
    };
    campaigns.set(userId, [...held, created]);
    send(response, 201, created);
    return;
  }

  if (method === "POST" && path === "/api/v1/applications") {
    const userId = callerId(request);
    if (userId === undefined) {
      response.writeHead(401).end();
      return;
    }

    // Recorded before the arming is checked, so a spec watching a retry sees the
    // key of the attempt that failed as well as the one that worked.
    const key = request.headers["idempotency-key"];
    if (typeof key === "string") {
      idempotencyKeys.set(userId, [...(idempotencyKeys.get(userId) ?? []), key]);
    }

    if (isFailing(userId, "create-application")) {
      sendProblem(response, 500, "internal", "The create write is armed to fail.");
      return;
    }

    const body = await readJson<CreateApplicationRequest>(request);

    if (body === null || body.role === null || body.role.trim() === "") {
      sendValidationProblem(response, { role: ["A role is required."] });
      return;
    }

    if (body.customFields !== null && plans.get(userId) !== "Pro") {
      sendProblem(response, 403, "custom_field.not_entitled", "Custom fields are part of Pro.");
      return;
    }

    const created = anApplication({
      campaignId: body.campaignId ?? defaultCampaignId(userId),
      companyId: body.companyName === null ? null : randomUUID(),
      companyName: body.companyName,
      role: body.role.trim(),
      compensation:
        body.compensation === null
          ? null
          : { amount: body.compensation.amount, currency: body.compensation.currency ?? "EUR" },
      location: body.location,
      workMode: body.workMode as ApplicationResponse["workMode"],
      postingUrl: body.postingUrl,
      source: body.source,
      // Absent means today, which the real handler computes in the account's own
      // timezone. The fake has one clock and no reason to pretend otherwise.
      appliedDate: body.appliedDate ?? new Date().toISOString().slice(0, 10),
      applicationDeadline: body.applicationDeadline,
      cvLabel: body.cvLabel,
      coverLetterLabel: body.coverLetterLabel,
      customFields: body.customFields ?? {},
    });

    applications.set(userId, [created, ...(applications.get(userId) ?? [])]);
    send(response, 201, created satisfies ApplicationResponse);
    return;
  }

  if (method === "GET" && path === "/api/v1/applications") {
    const token = bearerOf(request);
    const userId = token === null ? undefined : accessTokens.get(token);

    if (userId === undefined) {
      response.writeHead(401).end();
      return;
    }

    listCalls.set(userId, (listCalls.get(userId) ?? 0) + 1);

    const query = new URL(url, "http://fake-api.test").searchParams;
    const sortBy = query.get("sortCustomFieldId") ?? query.get("sortBy") ?? "appliedDate";
    const descending = (query.get("sortDirection") ?? "desc") === "desc";
    const stages = query.getAll("stage");
    const pipelineStages = query.getAll("pipelineStage");
    const ids = query.getAll("ids");
    const campaignId = query.get("campaignId");
    const words = (query.get("query") ?? "").toLowerCase().split(/\s+/).filter(Boolean);
    const limit = Number(query.get("limit") ?? 25);
    const cursor = query.get("cursor");

    const fieldId = query.get("customFieldId");
    const fieldValue = query.get("customFieldValue");
    const sortFieldId = query.get("sortCustomFieldId");

    if ((fieldId !== null || sortFieldId !== null) && plans.get(userId) !== "Pro") {
      sendProblem(
        response,
        403,
        "custom_field.query_not_entitled",
        "Filtering and sorting by a custom field requires Pro.",
      );
      return;
    }

    const definition = (customFields.get(userId) ?? []).find(({ id }) => id === fieldId);
    const sortedField = (customFields.get(userId) ?? []).find(({ id }) => id === sortFieldId);
    if (fieldId !== null && definition === undefined) {
      sendProblem(
        response,
        422,
        "custom_field.unknown_field",
        `No custom field with id ${fieldId} exists.`,
      );
      return;
    }

    if (definition?.type === "Number" && Number.isNaN(Number(fieldValue))) {
      sendProblem(
        response,
        422,
        "custom_field.value_invalid",
        `The value for '${definition.label}' must be a number.`,
      );
      return;
    }

    if (
      isFailingStageRead(userId, stages) ||
      (words.length > 0 && isFailing(userId, "search")) ||
      (ids.length > 0 && isFailing(userId, "reminder-subjects"))
    ) {
      sendProblem(response, 500, "server.error", "Something went wrong.");
      return;
    }

    let offset = 0;
    if (cursor !== null) {
      const decoded = decodeCursor(cursor);

      // The cursor carries the sort that issued it, exactly as the real one
      // does, so a walk cannot be continued under an order it did not start in.
      if (
        expiredCursors.has(userId) ||
        decoded === null ||
        decoded.sort !== sortTag(sortBy, descending)
      ) {
        expiredCursors.delete(userId);
        sendProblem(
          response,
          422,
          "cursor.sort_mismatch",
          "That cursor was issued for a different order.",
        );
        return;
      }

      offset = decoded.offset;
    }

    const all = (applications.get(userId) ?? [])
      // An absent campaignId is every campaign rather than none: the real API
      // applies the account's default, and a seed that names no campaign belongs
      // to it.
      .filter((application) => ids.length === 0 || ids.includes(application.id))
      .filter(({ role, companyName }) =>
        words.every((word) =>
          [role, companyName ?? ""].some((name) => name.toLowerCase().includes(word)),
        ),
      )
      .filter((application) => campaignId === null || application.campaignId === campaignId)
      .filter((application) => stages.length === 0 || stages.includes(application.stage))
      .filter(
        (application) =>
          pipelineStages.length === 0 ||
          pipelineStages.includes(pipelineStageOf(userId, application)),
      )
      .filter(
        ({ customFields: answers }) =>
          fieldId === null ||
          [answers[fieldId]]
            .flat()
            .map(String)
            .includes(fieldValue ?? ""),
      )
      .sort((a, b) => {
        if (sortFieldId !== null) {
          return compareAnswers(
            a.customFields[sortFieldId],
            b.customFields[sortFieldId],
            descending,
            sortedField?.type === "SingleSelect" ? sortedField.options : null,
          );
        }

        return sortBy === "nextDate"
          ? compareByNextDate(userId, a, b, descending)
          : compareApplications(a, b, sortBy, descending);
      });

    const items = all.slice(offset, offset + limit);
    const next = offset + items.length;

    send(response, 200, {
      items: items.map((application) =>
        toSummary(userId, application, query.getAll("showCustomFieldId")),
      ),
      // Null is the only stop signal the client reads, so it has to be null at
      // the end rather than a cursor pointing past the last row.
      nextCursor: next < all.length ? encodeCursor(sortTag(sortBy, descending), next) : null,
    } satisfies ApplicationPage);
    return;
  }

  if (method === "POST" && path === "/api/v1/applications/transitions") {
    const userId = callerId(request);
    if (userId === undefined) {
      response.writeHead(401).end();
      return;
    }

    const key = request.headers["idempotency-key"];
    if (typeof key === "string") {
      idempotencyKeys.set(userId, [...(idempotencyKeys.get(userId) ?? []), key]);
    }

    if (isFailing(userId, "transition-unavailable")) {
      sendProblem(response, 503, "idempotency.unavailable", "The idempotency store is down.");
      return;
    }

    const body = await readJson<TransitionApplicationsRequest>(request);
    const moves = body?.moves ?? [];
    const stages = moves.map((move) => toStageName(move.targetStage ?? ""));
    const ids = new Set(moves.map((move) => move.applicationId));
    if (moves.length === 0 || moves.length > 100 || ids.size < moves.length) {
      sendProblem(response, 422, "validation", "That is not a list of moves.");
      return;
    }

    const results = moves.map((move, index): ApplicationMoveResponse => {
      const applicationId = move.applicationId ?? "";
      const stage = stages[index];
      const application = (applications.get(userId) ?? []).find(({ id }) => id === applicationId);
      if (application === undefined || stage === undefined) {
        const detail = `No application with id ${applicationId} exists.`;
        return { applicationId, outcome: "NotFound", detail };
      }

      const kind = transitionKindOf(application.stage, stage);
      if (kind === null) {
        const detail = `An application cannot move from ${application.stage} to ${stage}.`;
        return { applicationId, outcome: "Illegal", detail };
      }

      applyMove(userId, application, stage, kind);
      return { applicationId, outcome: "Moved", detail: null };
    });

    send(response, 200, { results } satisfies TransitionApplicationsResponse);
    return;
  }

  const transitionMatch = TRANSITION_PATH.exec(path);
  if (method === "POST" && transitionMatch !== null) {
    const userId = callerId(request);
    if (userId === undefined) {
      response.writeHead(401).end();
      return;
    }

    // Recorded before anything can refuse the request, so an armed failure still
    // leaves the key visible to the spec that is about to watch it be re-issued.
    const key = request.headers["idempotency-key"];
    if (typeof key === "string") {
      idempotencyKeys.set(userId, [...(idempotencyKeys.get(userId) ?? []), key]);
    }

    const body = await readJson<{ targetStage: string | null }>(request);
    const target = body?.targetStage ?? "";

    if (isFailing(userId, "transition-in-flight")) {
      // Retry-After is what the client waits before re-issuing the same key.
      response.writeHead(409, { "content-type": "application/problem+json", "retry-after": "1" });
      response.end(
        JSON.stringify({
          type: "https://jobspect.test/problems/idempotency.in_flight",
          title: "Request failed",
          status: 409,
          detail: "That request is already being processed.",
          code: "idempotency.in_flight",
        }),
      );
      return;
    }

    if (isFailing(userId, "transition-unavailable")) {
      sendProblem(response, 503, "idempotency.unavailable", "The idempotency store is down.");
      return;
    }

    const application = (applications.get(userId) ?? []).find(
      (candidate) => candidate.id === transitionMatch[1],
    );

    if (application === undefined) {
      sendProblem(response, 404, "application.not_found", "No application for this account.");
      return;
    }

    // A stage that is not a stage is a different failure from a move that is not
    // allowed, and the two are keyed differently so a client can tell them apart.
    const stage = toStageName(target);
    if (stage === undefined) {
      send(response, 422, {
        type: "https://jobspect.test/problems/validation",
        title: "Request failed",
        status: 422,
        errors: { targetStage: ["The target stage is not a known pipeline stage."] },
      });
      return;
    }

    const kind = transitionKindOf(application.stage, stage);

    if (kind === null || isFailing(userId, "transition-illegal")) {
      sendProblem(
        response,
        422,
        "application.illegal_transition",
        `An application cannot move from ${application.stage} to ${stage}.`,
      );
      return;
    }

    applyMove(userId, application, stage, kind);

    send(response, 200, application satisfies ApplicationResponse);
    return;
  }

  const activityMatch = ACTIVITY_PATH.exec(path);
  if (activityMatch !== null && (method === "GET" || method === "POST")) {
    const userId = callerId(request);
    if (userId === undefined) {
      response.writeHead(401).end();
      return;
    }

    const applicationId = activityMatch[1] ?? "";

    if (method === "POST") {
      // Recorded before anything can refuse the request, so an armed failure
      // still leaves the key visible to the spec that is about to retry it.
      const key = request.headers["idempotency-key"];
      if (typeof key === "string") {
        idempotencyKeys.set(userId, [...(idempotencyKeys.get(userId) ?? []), key]);
      }

      if (isFailing(userId, "add-note")) {
        sendProblem(response, 500, "internal", "The add-note write is armed to fail.");
        return;
      }

      const body = await readJson<{ note: string | null }>(request);
      const note = body?.note ?? "";

      // The same two refusals the real validator makes, keyed to the same field.
      if (note.trim() === "") {
        send(response, 422, {
          type: "https://jobspect.test/problems/validation",
          title: "Request failed",
          status: 422,
          errors: { note: ["A note is required."] },
        });
        return;
      }

      if (note.length > NOTE_MAX_LENGTH) {
        send(response, 422, {
          type: "https://jobspect.test/problems/validation",
          title: "Request failed",
          status: 422,
          errors: { note: [`The note must be ${String(NOTE_MAX_LENGTH)} characters or fewer.`] },
        });
        return;
      }

      // Trimmed by the handler, so a note stored with its whitespace would be a
      // shape no client will ever read back.
      const entry = anActivityEntry({ kind: "Note", note: note.trim() });
      activity.set(userId, [...(activity.get(userId) ?? []), { applicationId, entry }]);

      send(response, 201, entry satisfies ActivityEntryResponse);
      return;
    }

    // Spent on the first refusal rather than left armed, which is what makes it
    // usable around a move: one read fails and the next succeeds, so a spec can
    // arm it after the page has rendered and ask what the screen does when the
    // history is read once and lost.
    if (isFailing(userId, "activity")) {
      sendProblem(response, 500, "internal", "The activity read is armed to fail.");
      return;
    }

    const query = new URL(url, "http://fake-api.test").searchParams;
    const limit = Number(query.get("limit") ?? 25);
    const cursor = query.get("cursor");

    let offset = 0;
    if (cursor !== null) {
      const decoded = decodeCursor(cursor);
      if (decoded === null) {
        send(response, 422, {
          type: "https://jobspect.test/problems/validation",
          title: "Request failed",
          status: 422,
          errors: { cursor: ["The cursor could not be read."] },
        });
        return;
      }

      offset = decoded.offset;
    }

    // Newest first, which is the order a history is read in and the reason a new
    // entry never disturbs a cursor already issued.
    const all = [...(activity.get(userId) ?? [])]
      .filter((stored) => stored.applicationId === applicationId)
      .map((stored) => stored.entry)
      .sort((a, b) =>
        a.occurredAt === b.occurredAt
          ? a.id < b.id
            ? 1
            : -1
          : a.occurredAt < b.occurredAt
            ? 1
            : -1,
      );

    const items = all.slice(offset, offset + limit);
    const next = offset + items.length;

    send(response, 200, {
      items,
      nextCursor: next < all.length ? encodeCursor("activity", next) : null,
    } satisfies ActivityPage);
    return;
  }

  const interviewsMatch = INTERVIEWS_PATH.exec(path);
  if (method === "GET" && interviewsMatch !== null) {
    const userId = callerId(request);
    if (userId === undefined) {
      response.writeHead(401).end();
      return;
    }

    if (isFailing(userId, "interviews")) {
      sendProblem(response, 500, "internal", "The interviews read is armed to fail.");
      return;
    }

    // Ascending by scheduled instant, as the real handler orders them. A panel
    // that had to sort what it was given would be papering over the endpoint.
    const items = (interviews.get(userId) ?? [])
      .filter((interview) => interview.applicationId === interviewsMatch[1])
      .sort((a, b) => (a.scheduledAt < b.scheduledAt ? -1 : 1));

    send(response, 200, { items, nextCursor: null } satisfies InterviewPage);
    return;
  }

  if (method === "POST" && interviewsMatch !== null) {
    const userId = callerId(request);
    if (userId === undefined) {
      response.writeHead(401).end();
      return;
    }

    // Recorded before the arming is checked, so a spec watching a retry sees the
    // key of the attempt that failed as well as the one that worked.
    const key = request.headers["idempotency-key"];
    if (typeof key === "string") {
      idempotencyKeys.set(userId, [...(idempotencyKeys.get(userId) ?? []), key]);
    }

    if (isFailing(userId, "create-interview")) {
      sendProblem(response, 500, "internal", "The interview write is armed to fail.");
      return;
    }

    const applicationId = interviewsMatch[1] ?? "";
    const body = await readJson<CreateInterviewRequest>(request);

    if (body === null) {
      sendProblem(response, 422, "interview.invalid", "A body is required.");
      return;
    }

    lastInterviewWrites.set(userId, body);

    // The parent has to be the caller's own or the whole route is absent, which
    // is what makes a round on somebody else's application a 404 rather than a
    // refusal naming it.
    if (!(applications.get(userId) ?? []).some((application) => application.id === applicationId)) {
      sendProblem(response, 404, "application.not_found", "No such application for this account.");
      return;
    }

    const errors = refuseInterviewWrite(body, undefined);
    if (errors !== null) {
      sendValidationProblem(response, errors);
      return;
    }

    const created = anInterview(applicationId, {
      scheduledAt: body.scheduledAt ?? "",
      type: body.type as InterviewResponse["type"],
      format: body.format as InterviewResponse["format"],
      // Always pending. The request has no outcome and the real handler writes
      // this one rather than reading it.
      outcome: "Pending",
      notes: body.notes,
    });

    interviews.set(userId, [...(interviews.get(userId) ?? []), created]);
    send(response, 201, created satisfies InterviewResponse);
    return;
  }

  const interviewMatch = INTERVIEW_PATH.exec(path);
  if (method === "PUT" && interviewMatch !== null) {
    const userId = callerId(request);
    if (userId === undefined) {
      response.writeHead(401).end();
      return;
    }

    const body = await readJson<UpdateInterviewRequest>(request);
    if (body === null) {
      sendProblem(response, 422, "interview.invalid", "A body is required.");
      return;
    }

    // Recorded before any refusal, so a spec can read what went out even when the
    // answer was no.
    lastInterviewWrites.set(userId, body);

    const stored = (interviews.get(userId) ?? []).find(
      (interview) =>
        interview.id === interviewMatch[2] && interview.applicationId === interviewMatch[1],
    );

    if (stored === undefined) {
      sendProblem(response, 404, "interview.not_found", "No such interview for this account.");
      return;
    }

    const errors = refuseInterviewWrite(body, body.outcome);
    if (errors !== null) {
      sendValidationProblem(response, errors);
      return;
    }

    // Every field, because that is what a replace means - and the notes are the
    // one a client is most likely to leave out.
    stored.scheduledAt = body.scheduledAt ?? "";
    stored.type = body.type as InterviewResponse["type"];
    stored.format = body.format as InterviewResponse["format"];
    stored.outcome = body.outcome as InterviewResponse["outcome"];
    stored.notes = body.notes;
    stored.updatedAt = new Date().toISOString();

    send(response, 200, stored satisfies InterviewResponse);
    return;
  }

  if (method === "POST" && path === "/__test/plan") {
    const body = await readJson<{ email: string; tier: PlanTier }>(request);
    const account = accounts.get(accountKey(body?.email ?? ""));

    if (body === null || account === undefined) {
      sendProblem(response, 404, "account.not_found", "Seed an account before its plan.");
      return;
    }

    plans.set(account.userId, body.tier);
    send(response, 204, undefined);
    return;
  }

  // What the client actually put on the wire, which is the only place the
  // full-replace rule can be checked end to end.
  if (method === "GET" && path === "/__test/last-update") {
    const email = new URL(url, "http://fake-api.test").searchParams.get("email") ?? "";
    const account = accounts.get(accountKey(email));

    send(response, 200, {
      body: account === undefined ? null : (lastUpdates.get(account.userId) ?? null),
    });
    return;
  }

  if (method === "GET" && path === "/__test/last-contact-write") {
    const email = new URL(url, "http://fake-api.test").searchParams.get("email") ?? "";
    const account = accounts.get(accountKey(email));

    send(response, 200, {
      body: account === undefined ? null : (lastContactWrites.get(account.userId) ?? null),
    });
    return;
  }

  if (method === "GET" && path === "/__test/last-interview-write") {
    const email = new URL(url, "http://fake-api.test").searchParams.get("email") ?? "";
    const account = accounts.get(accountKey(email));

    send(response, 200, {
      body: account === undefined ? null : (lastInterviewWrites.get(account.userId) ?? null),
    });
    return;
  }

  if (path.startsWith("/api/v1/analytics/")) {
    const userId = callerId(request);
    if (userId === undefined) {
      response.writeHead(401).end();
      return;
    }

    const resource = path.slice("/api/v1/analytics/".length);
    const campaignId = new URL(url, "http://fake-api.test").searchParams.get("campaignId");
    const entitled = plans.get(userId) === "Pro";
    const mine = (applications.get(userId) ?? []).filter(
      (application) => campaignId === null || application.campaignId === campaignId,
    );

    if (method === "GET") {
      analyticsRequests.set(userId, [...(analyticsRequests.get(userId) ?? []), resource]);
    }

    if (method === "GET" && resource === "overview") {
      if (isFailing(userId, "analytics-overview")) {
        sendProblem(response, 500, "internal", "The overview read is armed to fail.");
        return;
      }

      // Only the stages the account has. Filling in the rest is the client's job.
      const counts = new Map<string, number>();
      for (const { stage } of mine) counts.set(stage, (counts.get(stage) ?? 0) + 1);

      send(response, 200, {
        totalApplied: mine.length,
        pipeline: [...counts].map(([stage, count]) => ({ stage, count })),
      } satisfies AnalyticsOverviewResponse);
      return;
    }

    if (resource === "goal") {
      if (method === "GET") {
        if (isFailing(userId, "analytics-goal")) {
          sendProblem(response, 500, "internal", "The goal read is armed to fail.");
          return;
        }

        send(response, 200, weeklyGoal(userId));
        return;
      }

      if (method === "DELETE") {
        if (isFailing(userId, "clear-goal")) {
          sendProblem(response, 500, "internal", "Clearing the goal is armed to fail.");
          return;
        }

        // Open to every tier: it is the way back to what a free account may hold.
        analytics.set(userId, { ...analytics.get(userId), goal: undefined });
        send(response, 204, undefined);
        return;
      }

      if (method === "PUT") {
        // The route policy's refusal, which carries no code.
        if (!entitled) {
          sendUncodedProblem(response, 403, "Forbidden.");
          return;
        }

        if (isFailing(userId, "set-goal")) {
          sendProblem(response, 500, "internal", "Setting the goal is armed to fail.");
          return;
        }

        const body = await readJson<SetWeeklyGoalRequest>(request);
        const target = body?.target ?? null;

        if (target === null || target < 1 || target > 100) {
          sendValidationProblem(response, {
            target: [
              "The weekly target must be between 1 and 100. Delete the goal to stop tracking one.",
            ],
          });
          return;
        }

        const seed = analytics.get(userId);
        analytics.set(userId, { ...seed, goal: { target, applied: seed?.goal?.applied ?? 0 } });
        send(response, 200, weeklyGoal(userId));
        return;
      }
    }

    if (method === "GET" && !entitled) {
      sendUncodedProblem(response, 403, "Forbidden.");
      return;
    }

    if (method === "GET" && resource === "insights") {
      if (isFailing(userId, "analytics-insights")) {
        sendProblem(response, 500, "internal", "The insights read is armed to fail.");
        return;
      }

      send(response, 200, analytics.get(userId)?.insights ?? emptyInsights(mine.length));
      return;
    }

    if (method === "GET" && resource.startsWith("custom-fields/")) {
      if (isFailing(userId, "analytics-chart")) {
        sendProblem(
          response,
          503,
          "analytics.chart_unavailable",
          "This chart could not be built just now. The rest of the dashboard is unaffected.",
        );
        return;
      }

      const chart = analytics
        .get(userId)
        ?.charts?.find(({ definitionId }) => resource === `custom-fields/${definitionId}`);

      if (chart === undefined) {
        sendProblem(response, 404, "analytics.chart_not_found", "No chartable field of that id.");
        return;
      }

      send(response, 200, chart);
      return;
    }
  }

  if (method === "GET" && path === "/api/v1/billing/plan") {
    const userId = callerId(request);
    if (userId === undefined) {
      response.writeHead(401).end();
      return;
    }

    send(response, 200, {
      tier: plans.get(userId) ?? "Free",
      updatedAt: planChanges.get(userId) ?? null,
    } satisfies PlanStatusResponse);
    return;
  }

  if (method === "POST" && path === "/api/v1/billing/purchase") {
    const userId = callerId(request);
    if (userId === undefined) {
      response.writeHead(401).end();
      return;
    }

    recordIdempotencyKey(userId, request);

    if (isFailing(userId, "purchase")) {
      sendProblem(response, 500, "billing.payment_failed", "The payment could not be completed.");
      return;
    }

    if (plans.get(userId) !== "Pro") planChanges.set(userId, new Date().toISOString());
    plans.set(userId, "Pro");
    send(response, 200, {
      tier: "Pro",
      updatedAt: planChanges.get(userId) ?? null,
    } satisfies PlanStatusResponse);
    return;
  }

  const applicationMatch = APPLICATION_PATH.exec(path);
  if (method === "PUT" && applicationMatch !== null) {
    const userId = callerId(request);
    if (userId === undefined) {
      response.writeHead(401).end();
      return;
    }

    const stored = (applications.get(userId) ?? []).find(
      (application) => application.id === applicationMatch[1],
    );

    if (stored === undefined) {
      sendProblem(response, 404, "application.not_found", "No such application for this account.");
      return;
    }

    const body = await readJson<UpdateApplicationRequest>(request);
    if (body === null) {
      sendProblem(response, 422, "application.invalid", "A body is required.");
      return;
    }

    // Recorded before any refusal, so a spec can read what went out even when
    // the answer was no.
    lastUpdates.set(userId, body);

    const refusal = refuseUpdate(userId, stored, body);
    if (refusal !== null) {
      refusal(response);
      return;
    }

    applyUpdate(stored, body, customFields.get(userId) ?? []);
    send(response, 200, stored satisfies ApplicationResponse);
    return;
  }

  if (method === "DELETE" && applicationMatch !== null) {
    const userId = callerId(request);
    if (userId === undefined) {
      response.writeHead(401).end();
      return;
    }

    if (isFailing(userId, "delete-application")) {
      // 503 rather than 404, because the client reads a 404 as success - a
      // refusal has to be one it cannot mistake for the row already being gone.
      // Carries no `code`, which is what a real outage looks like: the status
      // families exist for exactly the failures no endpoint named.
      sendUncodedProblem(response, 503, "The service is unavailable.");
      return;
    }

    const held = applications.get(userId) ?? [];
    const index = held.findIndex((application) => application.id === applicationMatch[1]);

    if (index === -1) {
      // Including the second press of the same button, which the client reads
      // as success - the row is gone, which is what was asked for.
      sendProblem(response, 404, "application.not_found", "No such application for this account.");
      return;
    }

    held.splice(index, 1);
    applications.set(userId, held);
    response.writeHead(204).end();
    return;
  }

  if (method === "GET" && applicationMatch !== null) {
    const userId = callerId(request);
    if (userId === undefined) {
      response.writeHead(401).end();
      return;
    }

    const found = (applications.get(userId) ?? []).find(
      (application) => application.id === applicationMatch[1],
    );

    if (found === undefined) {
      // The same answer another account's application gets, which is the whole
      // point: absent and forbidden are indistinguishable from out here.
      sendProblem(response, 404, "application.not_found", "No such application for this account.");
      return;
    }

    send(response, 200, found satisfies ApplicationResponse);
    return;
  }

  const customFieldMatch = CUSTOM_FIELD_PATH.exec(path);
  if (
    (method === "POST" && path === "/api/v1/custom-fields") ||
    (method === "PUT" && customFieldMatch !== null)
  ) {
    const userId = callerId(request);
    if (userId === undefined) {
      response.writeHead(401).end();
      return;
    }

    // Both are the paid act, refused by the policy with no code.
    if (plans.get(userId) !== "Pro") {
      sendUncodedProblem(response, 403, "Forbidden.");
      return;
    }

    const held = customFields.get(userId) ?? [];
    const target = held.find(({ id }) => id === customFieldMatch?.[1]);
    if (method === "PUT" && target === undefined) {
      sendProblem(response, 404, "custom_field.not_found", "No custom field with that id exists.");
      return;
    }

    const body = await readJson<CreateCustomFieldRequest & UpdateCustomFieldRequest>(request);
    const label = body?.label?.trim() ?? "";
    const options = body?.options ?? [];
    const type = target?.type ?? (body?.type as CustomFieldResponse["type"]);
    const isArchived = target === undefined ? false : (body?.isArchived ?? false);

    if (label === "") {
      sendValidationProblem(response, { label: ["A label is required."] });
      return;
    }

    if ((type === "SingleSelect" || type === "MultiSelect") !== options.length > 0) {
      sendProblem(
        response,
        422,
        "custom_field.options_invalid",
        `A ${type} field must offer at least one option.`,
      );
      return;
    }

    if (
      !isArchived &&
      held.some((field) => field !== target && !field.isArchived && field.label === label)
    ) {
      sendProblem(
        response,
        409,
        "custom_field.label_taken",
        `A custom field named '${label}' already exists.`,
      );
      return;
    }

    if (target !== undefined) {
      Object.assign(target, { label, options, isArchived, updatedAt: new Date().toISOString() });
      send(response, 200, target);
      return;
    }

    recordIdempotencyKey(userId, request);
    const created = aCustomField({ label, options, type });
    customFields.set(userId, [...held, created]);
    send(response, 201, created);
    return;
  }

  if (method === "GET" && path === "/api/v1/custom-fields") {
    const userId = callerId(request);
    if (userId === undefined) {
      response.writeHead(401).end();
      return;
    }

    if (isFailing(userId, "custom-fields")) {
      sendProblem(response, 500, "internal", "The custom-fields read is armed to fail.");
      return;
    }

    // A bare array rather than the paged envelope, and ungated: defining a field
    // is the paid capability, reading the definitions back is not.
    send(response, 200, (customFields.get(userId) ?? []) satisfies CustomFieldResponse[]);
    return;
  }

  if (method === "GET" && path === "/api/v1/contacts") {
    const userId = callerId(request);
    if (userId === undefined) {
      response.writeHead(401).end();
      return;
    }

    if (isFailing(userId, "contacts")) {
      sendProblem(response, 500, "internal", "The contacts read is armed to fail.");
      return;
    }

    const applicationId = new URL(url, "http://fake-api.test").searchParams.get("applicationId");

    const items = (contacts.get(userId) ?? [])
      .filter((contact) => applicationId === null || contact.applicationId === applicationId)
      .sort((a, b) => (a.name < b.name ? -1 : 1));

    send(response, 200, { items, nextCursor: null } satisfies ContactPage);
    return;
  }

  if (method === "POST" && path === "/api/v1/contacts") {
    const userId = callerId(request);
    if (userId === undefined) {
      response.writeHead(401).end();
      return;
    }

    // Recorded before the arming is checked, so a spec watching a retry sees the
    // key of the attempt that failed as well as the one that worked.
    const key = request.headers["idempotency-key"];
    if (typeof key === "string") {
      idempotencyKeys.set(userId, [...(idempotencyKeys.get(userId) ?? []), key]);
    }

    if (isFailing(userId, "create-contact")) {
      sendProblem(response, 500, "internal", "The contact write is armed to fail.");
      return;
    }

    const body = await readJson<CreateContactRequest>(request);
    if (body === null) {
      sendProblem(response, 422, "contact.invalid", "A body is required.");
      return;
    }

    lastContactWrites.set(userId, body);

    const errors = refuseContactWrite(body);
    if (errors !== null) {
      sendValidationProblem(response, errors);
      return;
    }

    // A link the caller does not own is the contact-scoped refusal rather than a
    // 404: the route is not the application's, so nothing about it is absent.
    if (
      body.applicationId !== null &&
      !(applications.get(userId) ?? []).some((application) => application.id === body.applicationId)
    ) {
      sendProblem(
        response,
        422,
        "contact.unknown_application",
        "That application does not exist for this account.",
      );
      return;
    }

    const created = aContact(body.applicationId ?? "", {
      companyId: body.companyId,
      name: body.name ?? "",
      role: body.role as ContactResponse["role"],
      email: body.email,
      phone: body.phone,
      notes: body.notes,
    });

    contacts.set(userId, [...(contacts.get(userId) ?? []), created]);
    send(response, 201, created satisfies ContactResponse);
    return;
  }

  const contactMatch = CONTACT_PATH.exec(path);
  if (method === "PUT" && contactMatch !== null) {
    const userId = callerId(request);
    if (userId === undefined) {
      response.writeHead(401).end();
      return;
    }

    const body = await readJson<UpdateContactRequest>(request);
    if (body === null) {
      sendProblem(response, 422, "contact.invalid", "A body is required.");
      return;
    }

    // Recorded before any refusal, so a spec can read what went out even when the
    // answer was no.
    lastContactWrites.set(userId, body);

    const stored = (contacts.get(userId) ?? []).find((contact) => contact.id === contactMatch[1]);

    if (stored === undefined) {
      sendProblem(response, 404, "contact.not_found", "No such contact for this account.");
      return;
    }

    const errors = refuseContactWrite(body);
    if (errors !== null) {
      sendValidationProblem(response, errors);
      return;
    }

    // Every field, because that is what a replace means - the two links most of
    // all, since nothing on the screen would look wrong if they were dropped.
    stored.applicationId = body.applicationId;
    stored.companyId = body.companyId;
    stored.name = body.name ?? "";
    stored.role = body.role as ContactResponse["role"];
    stored.email = body.email;
    stored.phone = body.phone;
    stored.notes = body.notes;
    stored.updatedAt = new Date().toISOString();

    send(response, 200, stored satisfies ContactResponse);
    return;
  }

  if (method === "POST" && path === "/api/v1/identity/register") {
    const body = await readJson<RegisterRequest>(request);
    const email = body?.email ?? "";
    const password = body?.password ?? "";

    if (accounts.has(accountKey(email))) {
      sendProblem(
        response,
        409,
        "registration.email_taken",
        "That email address already has an account.",
      );
      return;
    }

    const account = createAccount(email, password, body?.timeZoneId ?? null);
    send(response, 201, issueTokens(account.userId));
    return;
  }

  if (method === "POST" && path === "/api/v1/identity/login") {
    const body = await readJson<LoginRequest>(request);
    const account = accounts.get(accountKey(body?.email ?? ""));

    // One refusal for both halves, as the real handler does: saying which was
    // wrong is how an attacker learns which addresses have accounts.
    if (account === undefined || account.password !== body?.password) {
      sendProblem(response, 401, "auth.invalid_credentials", "The email or password is incorrect.");
      return;
    }

    send(response, 200, issueTokens(account.userId));
    return;
  }

  if (method === "POST" && path === "/api/v1/identity/refresh") {
    const body = await readJson<RefreshRequest>(request);
    const record =
      body?.refreshToken === undefined ? undefined : refreshTokens.get(body.refreshToken ?? "");

    if (record === undefined) {
      sendProblem(response, 401, "refresh_token.invalid", "That refresh token is not usable.");
      return;
    }

    // Presenting a retired token is what the real API reads as a replay, and it
    // answers by revoking the whole family. Modelled because the client's
    // handling of it is the one path where getting this wrong signs a user out
    // everywhere.
    if (record.retired) {
      for (const [token, candidate] of refreshTokens) {
        if (candidate.userId === record.userId) refreshTokens.delete(token);
      }

      sendProblem(
        response,
        401,
        "refresh_token.reuse_detected",
        "That refresh token was already used.",
      );
      return;
    }

    record.retired = true;
    rotations.set(record.userId, (rotations.get(record.userId) ?? 0) + 1);
    send(response, 200, issueTokens(record.userId));
    return;
  }

  if (method === "POST" && path === "/api/v1/identity/logout") {
    const body = await readJson<LogoutRequest>(request);
    const token = body?.refreshToken ?? "";
    const record = refreshTokens.get(token);

    if (record !== undefined) record.retired = true;

    // 204 whether or not the token was known: signing out is idempotent, and an
    // error here would leave the caller unsure whether to clear its own state.
    send(response, 204, undefined);
    return;
  }

  if (method === "GET" && path === "/api/v1/account") {
    const token = bearerOf(request);
    const userId = token === null ? undefined : accessTokens.get(token);
    const account = userId === undefined ? undefined : accountById(userId);

    if (account === undefined) {
      // Bodyless, which is the shape the client reads as a stale token.
      response.writeHead(401).end();
      return;
    }

    send(response, 200, {
      userId: account.userId,
      email: account.email,
      timeZoneId: account.timeZoneId,
      createdAt: account.createdAt,
    } satisfies AccountResponse);
    return;
  }

  if (path === "/api/v1/account" || path === "/api/v1/account/export") {
    const userId = callerId(request);
    const account = userId === undefined ? undefined : accountById(userId);

    if (userId === undefined || account === undefined) {
      response.writeHead(401).end();
      return;
    }

    if (method === "PUT") {
      const body = await readJson<UpdateAccountRequest>(request);
      const timeZoneId = body?.timeZoneId ?? "";

      if (!isTimeZone(timeZoneId)) {
        sendValidationProblem(response, {
          timeZoneId: ['The timezone must be a valid IANA id, e.g. "Europe/Belgrade".'],
        });
        return;
      }

      account.timeZoneId = timeZoneId;
      send(response, 200, {
        userId: account.userId,
        email: account.email,
        timeZoneId,
        createdAt: account.createdAt,
      } satisfies AccountResponse);
      return;
    }

    if (method === "DELETE") {
      if (isFailing(userId, "delete-account")) {
        sendProblem(response, 500, "internal", "Deleting the account is armed to fail.");
        return;
      }

      accounts.delete(accountKey(account.email));
      send(response, 204, undefined);
      return;
    }

    if (method === "GET") {
      if (plans.get(userId) !== "Pro") {
        sendUncodedProblem(response, 403, "Forbidden.");
        return;
      }

      if (isFailing(userId, "export")) {
        sendProblem(response, 500, "internal", "The export is armed to fail.");
        return;
      }

      send(response, 200, { accountId: userId, applications: applications.get(userId) ?? [] });
      return;
    }
  }

  sendProblem(response, 404, "not_found", `The fake API does not serve ${method} ${path}.`);
}

const port = Number(process.env.PORT ?? 3201);

server.listen(port, "127.0.0.1", () => {
  console.log(`Fake API listening on http://127.0.0.1:${String(port)}`);
});

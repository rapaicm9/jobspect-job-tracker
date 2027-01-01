import { createSerializer, parseAsArrayOf, parseAsString, parseAsStringLiteral } from "nuqs/server";

import { campaignScopeParsers } from "@/features/campaigns";
import { ACTIVE_STAGES, TERMINAL_STAGES, type TerminalStage } from "@/lib/enums";

/**
 * What the URL owns: what is being looked at, and nothing about how.
 *
 * Filters and sort go here so a link carries them. The cursor never does - a
 * keyset cursor is a position in a walk rather than a page number, and a link to
 * one means nothing to anybody whose list has moved since. Row height and which
 * details show are the mirror image and live in a cookie: nobody wants to send
 * someone a link that also changes their row height.
 */

/** What the list offers to order by. Role and stage are deliberately absent. */
export const SORT_KEYS = ["nextDate", "appliedDate"] as const;
export type SortKey = (typeof SORT_KEYS)[number];

export const SORT_DIRECTIONS = ["asc", "desc"] as const;
export type SortDirection = (typeof SORT_DIRECTIONS)[number];

/** What needs doing next, first. */
export const DEFAULT_SORT: SortKey = "nextDate";
export const DEFAULT_DIRECTION: SortDirection = "asc";

/** The way round each order is most often wanted, for the first press of its heading. */
export const NATURAL_DIRECTION: Record<SortKey, SortDirection> = {
  nextDate: "asc",
  appliedDate: "desc",
};

/** What the API will take. */
export const MAX_QUERY_LENGTH = 100;

/**
 * Parsed from `nuqs/server` rather than the client entry: these definitions are
 * imported by both sides and have to be the same objects, which is the shape the
 * library's own guidance takes.
 *
 * `stage` and `lane` are parsed as plain strings rather than against the union.
 * Nothing is lost: the query narrows unknown values away before the request goes
 * out, so junk in the URL is ignored rather than sent on to be refused.
 */
export const filterParsers = {
  /** Where an application is now, outcomes included. */
  stage: parseAsArrayOf(parseAsString).withDefault([]),
  /** How far along the pipeline it is, or was when it closed. */
  lane: parseAsArrayOf(parseAsString).withDefault([]),
  /** Words that each have to be in the role or the company's name. */
  query: parseAsString,
  sortBy: parseAsStringLiteral(SORT_KEYS).withDefault(DEFAULT_SORT),
  sortDirection: parseAsStringLiteral(SORT_DIRECTIONS).withDefault(DEFAULT_DIRECTION),
  // One of the account's own fields. Paid, and dropped by the page for an
  // account that may not use them rather than sent on to be refused.
  customFieldId: parseAsString,
  customFieldValue: parseAsString,
  /** Replaces `sortBy` when set: a list has one order. */
  sortCustomFieldId: parseAsString,
  // The campaign scope is not this list's to define - it is a context spanning
  // three screens - but the list has to read it, so the parser comes from the
  // slice that owns it rather than being declared again here.
  ...campaignScopeParsers,
};

export interface ApplicationFilters {
  stage: string[];
  lane: string[];
  query: string | null;
  sortBy: SortKey;
  sortDirection: SortDirection;
  /** The next two mean something only together. */
  customFieldId: string | null;
  customFieldValue: string | null;
  sortCustomFieldId: string | null;
  /** Absent means every campaign on the account. */
  campaignId: string | null;
}

export const DEFAULT_FILTERS: ApplicationFilters = {
  stage: [],
  lane: [],
  query: null,
  sortBy: DEFAULT_SORT,
  sortDirection: DEFAULT_DIRECTION,
  customFieldId: null,
  customFieldValue: null,
  sortCustomFieldId: null,
  campaignId: null,
};

/** Every application, most recently applied to first, for a screen that is not this list. */
export const NEWEST_FIRST: ApplicationFilters = {
  ...DEFAULT_FILTERS,
  sortBy: "appliedDate",
  sortDirection: "desc",
};

function isAnyOf(values: readonly string[], members: readonly string[]): boolean {
  return values.length > 0 && values.every((value) => members.includes(value));
}

function isAllOf(values: readonly string[], members: readonly string[]): boolean {
  return isAnyOf(values, members) && members.every((member) => values.includes(member));
}

/**
 * The same list, said the way the controls say it.
 *
 * A link may name some of the active stages, as every link to this list used to.
 * That is the open applications in those lanes, and saying it so is what lets the
 * lane headings show it and undo it.
 */
export function asShown(filters: ApplicationFilters): ApplicationFilters {
  const { stage, lane } = filters;
  if (lane.length > 0 || !isAnyOf(stage, ACTIVE_STAGES) || isAllOf(stage, ACTIVE_STAGES)) {
    return filters;
  }

  return { ...filters, stage: [...ACTIVE_STAGES], lane: stage };
}

export const SHOWS = ["all", "active", "closed"] as const;
/** All of them, the open ones or the closed ones. */
export type Show = (typeof SHOWS)[number];

export const STAGES_SHOWN: Record<Show, readonly string[]> = {
  all: [],
  active: ACTIVE_STAGES,
  closed: TERMINAL_STAGES,
};

/** Null for a mix of open stages and outcomes, which only a link can ask for. */
export function showOf({ stage }: ApplicationFilters): Show | null {
  if (stage.length === 0) return "all";
  if (isAllOf(stage, ACTIVE_STAGES)) return "active";

  return isAnyOf(stage, TERMINAL_STAGES) ? "closed" : null;
}

/** The outcomes picked out from the closed ones. All four is every closed one, so none is. */
export function outcomesOf({ stage }: ApplicationFilters): TerminalStage[] {
  if (!isAnyOf(stage, TERMINAL_STAGES) || isAllOf(stage, TERMINAL_STAGES)) return [];

  return TERMINAL_STAGES.filter((outcome) => stage.includes(outcome));
}

/** With one added or taken out. */
export function toggled(values: readonly string[], value: string): string[] {
  return values.includes(value) ? values.filter((each) => each !== value) : [...values, value];
}

/** The same list without the paid half, for an account that may not ask for it. */
export function withoutCustomFields(filters: ApplicationFilters): ApplicationFilters {
  return { ...filters, customFieldId: null, customFieldValue: null, sortCustomFieldId: null };
}

const serialise = createSerializer(filterParsers);

/**
 * The same filters as an address has them, and in one order however they were come by, so
 * that two of these can be compared.
 */
export function toSearch(filters: ApplicationFilters): string {
  return serialise(filters).replace(/^\?/, "");
}

/** Whether anything is narrowing the list, so an empty one can say why. */
export function isNarrowed(filters: ApplicationFilters): boolean {
  return (
    filters.stage.length > 0 ||
    filters.lane.length > 0 ||
    (filters.query ?? "").trim() !== "" ||
    filters.customFieldId !== null
  );
}

/** What takes all of that away and leaves the order and the campaign. */
export const NOT_NARROWED = {
  stage: null,
  lane: null,
  query: null,
  customFieldId: null,
  customFieldValue: null,
} as const;

/** What the key of every list begins with, whatever it is of. */
export const EVERY_LIST = ["applications"] as const;

/**
 * The cache key, and it has to carry every filter.
 *
 * ADR 0008 invalidates a cursor in flight when the order changes, so two filter
 * sets sharing a key would hand the second one the first one's cursor - which
 * the API answers with a sort mismatch. Starting a new walk on any change is
 * required rather than tidy.
 */
export function applicationsQueryKey(filters: ApplicationFilters): readonly unknown[] {
  return [
    ...EVERY_LIST,
    // First, because it is the coarsest: two campaigns are two lists, not one
    // list read two ways. Leaving it out would hand a new campaign the previous
    // one's cached rows and its cursor.
    filters.campaignId,
    [...filters.stage].sort(),
    [...filters.lane].sort(),
    (filters.query ?? "").trim(),
    filters.sortBy,
    filters.sortDirection,
    filters.customFieldId,
    filters.customFieldValue,
    filters.sortCustomFieldId,
  ];
}

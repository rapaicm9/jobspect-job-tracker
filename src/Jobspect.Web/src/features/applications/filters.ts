import { parseAsArrayOf, parseAsString, parseAsStringLiteral } from "nuqs/server";

import { campaignScopeParsers } from "@/features/campaigns";

/**
 * What the URL owns: what is being looked at, and nothing about how.
 *
 * Filters and sort go here so a link carries them. The cursor never does - a
 * keyset cursor is a position in a walk rather than a page number, and a link to
 * one means nothing to anybody whose list has moved since. Row density and
 * columns are the mirror image and live in a cookie: nobody wants to send
 * someone a link that also changes their row height.
 */

/** What the endpoint will order by. Role and stage are deliberately absent. */
export const SORT_KEYS = ["appliedDate", "applicationDeadline"] as const;
export type SortKey = (typeof SORT_KEYS)[number];

export const SORT_DIRECTIONS = ["desc", "asc"] as const;
export type SortDirection = (typeof SORT_DIRECTIONS)[number];

/** The API's own default, restated so the client and the URL agree on it. */
export const DEFAULT_SORT: SortKey = "appliedDate";
export const DEFAULT_DIRECTION: SortDirection = "desc";

/**
 * Parsed from `nuqs/server` rather than the client entry: these definitions are
 * imported by both sides and have to be the same objects, which is the shape the
 * library's own guidance takes.
 *
 * `stage` is parsed as plain strings rather than against the stage union,
 * because the union lives behind `server-only` and a client component cannot
 * import it. Nothing is lost: the query narrows unknown values away before the
 * request goes out, so junk in the URL is ignored rather than sent on to be
 * refused.
 */
export const filterParsers = {
  stage: parseAsArrayOf(parseAsString).withDefault([]),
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
  sortBy: DEFAULT_SORT,
  sortDirection: DEFAULT_DIRECTION,
  customFieldId: null,
  customFieldValue: null,
  sortCustomFieldId: null,
  campaignId: null,
};

/** The same list without the paid half, for an account that may not ask for it. */
export function withoutCustomFields(filters: ApplicationFilters): ApplicationFilters {
  return { ...filters, customFieldId: null, customFieldValue: null, sortCustomFieldId: null };
}

/** Whether anything is narrowing the list, so an empty one can say why. */
export function isNarrowed(filters: ApplicationFilters): boolean {
  return filters.stage.length > 0 || filters.customFieldId !== null;
}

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
    "applications",
    // First, because it is the coarsest: two campaigns are two lists, not one
    // list read two ways. Leaving it out would hand a new campaign the previous
    // one's cached rows and its cursor.
    filters.campaignId,
    [...filters.stage].sort(),
    filters.sortBy,
    filters.sortDirection,
    filters.customFieldId,
    filters.customFieldValue,
    filters.sortCustomFieldId,
  ];
}

import type { Stage, UnknownStage } from "@/lib/enums";

/** An application as the palette lists one. */
export interface FoundApplication {
  id: string;
  role: string;
  companyName: string | null;
  stage: Stage | UnknownStage;
}

export type FoundApplications =
  { kind: "found"; applications: FoundApplication[]; more: boolean } | { kind: "failed" };

/** Fewer than this matches half of what there is. */
export const MIN_SEARCH_LENGTH = 2;

/** What the API will take. */
export const MAX_SEARCH_LENGTH = 100;

/** "Frontend Engineer at Acme", which is also what a search is matched against. */
export function describeFound({ role, companyName }: FoundApplication): string {
  return companyName === null ? role : `${role} at ${companyName}`;
}

/**
 * The API's rule, for what is already on the screen: each word, in the role or the
 * company.
 *
 * The next answer is a moment away while somebody is typing, and until it comes the
 * last one is still listed. This takes out of it what no longer matches.
 */
export function stillMatching(found: FoundApplication[], query: string): FoundApplication[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);

  return found.filter(({ role, companyName }) =>
    words.every((word) =>
      [role, companyName ?? ""].some((name) => name.toLowerCase().includes(word)),
    ),
  );
}

"use server";

import { z } from "zod";

import { listApplications, NEWEST_FIRST } from "@/features/applications";

import {
  MAX_SEARCH_LENGTH,
  MIN_SEARCH_LENGTH,
  type FoundApplications,
} from "../found-applications";

/** As many as the palette shows without scrolling past the commands above them. */
const LIMIT = 8;

const inputSchema = z.object({
  query: z.string().trim().min(MIN_SEARCH_LENGTH).max(MAX_SEARCH_LENGTH),
});

/**
 * The applications a search names, newest first, for the palette.
 *
 * Across every campaign whatever the screen is scoped to, and closed ones with the
 * rest: it is asked for one application by name, and "nothing matches" would be a
 * wrong answer to that.
 *
 * Called as somebody types, from the input's own handler. A failure is returned
 * rather than thrown, so that the commands beside it go on working.
 */
export async function findApplications(input: unknown): Promise<FoundApplications> {
  const parsed = inputSchema.safeParse(input);
  if (!parsed.success) return { kind: "failed" };

  const page = await listApplications({
    filters: { ...NEWEST_FIRST, query: parsed.data.query },
    limit: LIMIT,
  });
  if (page.kind !== "page") return { kind: "failed" };

  return {
    kind: "found",
    applications: page.rows.map(({ id, role, companyName, stage }) => ({
      id,
      role,
      companyName,
      stage,
    })),
    more: page.nextCursor !== null,
  };
}

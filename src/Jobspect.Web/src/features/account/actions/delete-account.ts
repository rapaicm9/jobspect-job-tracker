"use server";

import { redirect } from "next/navigation";
import { z } from "zod";

import { api } from "@/server/api/client";
import { getAccount, requireSession, UpstreamError } from "@/server/dal";
import { callAuthenticated } from "@/server/session/call";
import { destroySession } from "@/server/session/lifecycle";

import { emailMatches } from "../email-matches";

const inputSchema = z.object({ email: z.string().max(1000) });

/** Success never returns: the session is gone and so is the page. */
export type DeleteAccountResult = { kind: "mismatch" } | { kind: "failed" };

/**
 * Erases the account, then ends the session that asked for it.
 *
 * The typed address is checked here as well as in the dialog, because this
 * export is a public endpoint and there is no undoing what it does.
 *
 * The API accepts the erasure and carries it out a moment later, so the session
 * is closed at once rather than left to be refused.
 */
export async function deleteAccount(input: unknown): Promise<DeleteAccountResult> {
  const parsed = inputSchema.safeParse(input);
  if (!parsed.success) return { kind: "mismatch" };

  const session = await requireSession();

  let account;
  try {
    account = await getAccount();
  } catch (cause) {
    if (cause instanceof UpstreamError) return { kind: "failed" };
    throw cause;
  }

  if (account === null) return { kind: "failed" };
  if (!emailMatches(parsed.data.email, account.email)) return { kind: "mismatch" };

  const result = await callAuthenticated(session, (init) => api.DELETE("/api/v1/account", init));
  if (!result.ok) return { kind: "failed" };

  await destroySession();
  redirect("/login?reason=deleted");
}

import "server-only";

import { callApi, type ApiResult } from "@/server/api/client";
import { sessionRefresher, type Refresher } from "@/server/session/refresh";

/**
 * What a call is made with: the token it carries, and the session to refresh if
 * that token is refused. A `Session` from the DAL is one.
 */
export interface Credential {
  sid: string;
  accessToken: string;
}

/**
 * A call that takes its credential as headers, so it can be issued twice.
 *
 * The token travels on the request rather than through anything registered at
 * startup. `instrumentation.ts` is bundled apart from the application, so a
 * value it writes into a module here lands in a copy no page ever reads.
 */
export type AuthenticatedSend<T> = (init: {
  headers: Record<string, string>;
}) => Promise<{ data?: T; error?: unknown; response: Response }>;

export type AuthenticatedCaller = <T>(
  credential: Credential,
  send: AuthenticatedSend<T>,
) => Promise<ApiResult<T>>;

function bearer(accessToken: string): { headers: Record<string, string> } {
  return { headers: { Authorization: `Bearer ${accessToken}` } };
}

/**
 * One API call with a single retry on a stale token.
 *
 * Proactive rotation covers the tokens that age out, which is nearly all of
 * them. What it cannot see is a token invalidated before its expiry - a
 * logout-all on another device bumps the account's token version and every
 * access token in circulation stops working with time still on the clock. That
 * arrives as the bodyless 401, and it is the only 401 refreshing repairs.
 *
 * Exactly one retry. A second stale token means something other than an aged
 * credential, and a third attempt turns a broken session into a loop.
 *
 * This lives beside the session rather than under `src/server/api/` because it
 * needs both layers, and the API client cannot import the session layer that
 * already imports it.
 */
export function createAuthenticatedCaller(refresher: Refresher): AuthenticatedCaller {
  return async function callAuthenticated({ sid, accessToken }, send) {
    const first = await callApi(() => send(bearer(accessToken)));
    if (first.ok || first.failure.kind !== "token-stale") return first;

    const outcome = await refresher.forceRefresh(sid, accessToken);
    if (outcome.kind !== "fresh" && outcome.kind !== "refreshed") return first;

    return callApi(() => send(bearer(outcome.tokens.accessToken)));
  };
}

let caller: AuthenticatedCaller | undefined;

export const callAuthenticated: AuthenticatedCaller = (credential, send) =>
  (caller ??= createAuthenticatedCaller(sessionRefresher()))(credential, send);

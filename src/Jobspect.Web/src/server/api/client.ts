import "server-only";

import createClient, { type Client, type Middleware } from "openapi-fetch";

import { setUnknownMemberReporter } from "@/lib/enums";
import { logApiFailure, logUnknownMember } from "@/server/telemetry/log";
import { countApiFailure, countUnknownMember } from "@/server/telemetry/metrics";

import { classify, type ApiFailure, type ProblemBody } from "./errors";
import type { paths } from "./schema";

/**
 * Server-to-server over plain HTTP by design. Node does not read the Windows
 * certificate store, so the dev certificate fails here even where it is trusted
 * for a browser, and the deployed topology terminates TLS at the proxy.
 */
export function requireBaseUrl(): string {
  const baseUrl = process.env.JOBSPECT_API_BASE_URL;

  if (!baseUrl) {
    throw new Error(
      "JOBSPECT_API_BASE_URL is not set. The AppHost supplies it; a bare `next dev` will not.",
    );
  }

  return baseUrl;
}

// Here because nothing reads a response without importing this module.
setUnknownMemberReporter((union, value) => {
  countUnknownMember(union);
  logUnknownMember(union, value);
});

/** Nothing should take this long. Past it the user is staring at a spinner. */
const REQUEST_BUDGET_MS = 10_000;

/** Spend the user's budget. */
const budget: Middleware = {
  onRequest({ request }) {
    // Preserve any caller signal - a cancelled render still has to cancel the
    // call - and let whichever fires first win.
    const timeout = AbortSignal.timeout(REQUEST_BUDGET_MS);
    const signal =
      request.signal instanceof AbortSignal ? AbortSignal.any([request.signal, timeout]) : timeout;

    return new Request(request, { signal });
  },
};

/**
 * A request that never produced a response: DNS, refused connection, the budget
 * above firing. Carried as a value so callers branch on it like any other
 * failure instead of wrapping every call in try/catch.
 */
export class NetworkError extends Error {
  constructor(
    cause: unknown,
    readonly address: string,
  ) {
    super("The request did not complete.", { cause });
    this.name = "NetworkError";
  }
}

/** Translate failures. */
const errors: Middleware = {
  onError({ error, request }) {
    return new NetworkError(error, request.url);
  },
};

let client: Client<paths> | undefined;

function build(): Client<paths> {
  const created = createClient<paths>({
    baseUrl: requireBaseUrl(),
    // Resolve `fetch` per call rather than letting the client capture it at
    // construction. This module is imported long before anything that wraps the
    // global - Next's own instrumentation, MSW in the test suite - and a captured
    // reference silently bypasses all of it.
    fetch: (request) => globalThis.fetch(request),
  });

  created.use(budget, errors);

  return created;
}

/**
 * Built on first use rather than on import.
 *
 * The base URL is deployment configuration, and reading it at module scope made
 * this module unimportable without it - which `next build` hits while collecting
 * page data, so the application could not be built without the runtime
 * environment it was going to be run in. The check has not been softened, only
 * moved: `instrumentation.ts` still makes a missing value fail the server at
 * startup, so nothing reaches a user before it is noticed.
 */
export const api: Client<paths> = new Proxy({} as Client<paths>, {
  get: (_target, property, receiver) => Reflect.get((client ??= build()), property, receiver),
});

export type ApiResult<T> = { ok: true; data: T } | { ok: false; failure: ApiFailure };

/**
 * Turns one `openapi-fetch` outcome into the union features branch on.
 *
 * Classification lives here rather than in a middleware because a middleware
 * only sees a `Response`, and reading its body there would consume the stream
 * `openapi-fetch` is about to parse. By this point the body is already parsed,
 * so there is nothing to clone and nothing to read twice.
 */
export function toResult<T>(outcome: {
  data?: T;
  error?: unknown;
  response: Response;
}): ApiResult<T> {
  const { data, error, response } = outcome;

  if (response.ok) {
    // A 204 is a success carrying nothing, and it has to be told apart from a
    // body that failed to arrive - the same `data === undefined` means "there
    // was never anything here" in one case and "something went wrong parsing
    // it" in the other. Classifying by status is the only way to know which,
    // and getting it wrong reads as a mysterious failure on a call that worked.
    if (response.status === 204) {
      return { ok: true, data: undefined as T };
    }

    if (data !== undefined) {
      return { ok: true, data };
    }
  }

  const body = isProblemBody(error) ? error : null;
  return { ok: false, failure: classify(response.status, body, response.headers) };
}

const LONGEST_WAIT_SECONDS = 2;

/**
 * Wraps a call so a network failure arrives as a value rather than a throw.
 * Everything else - every status the API can answer with - already comes back
 * through `toResult`.
 */
export async function callApi<T>(
  send: () => Promise<{ data?: T; error?: unknown; response: Response }>,
  { waitOutRateLimit = true }: { waitOutRateLimit?: boolean } = {},
): Promise<ApiResult<T>> {
  let { result, address } = await settle(send);

  // Once, and only for a wait nobody would notice. The API refuses on the budget
  // before it runs anything, so asking again is safe for a write too; a longer
  // wait is the reader's to be told about.
  if (waitOutRateLimit && !result.ok && result.failure.kind === "rate-limited") {
    const seconds = result.failure.retryAfterSeconds ?? 1;

    if (seconds <= LONGEST_WAIT_SECONDS) {
      await new Promise((resolve) => setTimeout(resolve, seconds * 1_000));
      ({ result, address } = await settle(send));
    }
  }

  if (!result.ok) {
    countApiFailure(result.failure);
    logApiFailure(result.failure, address);
  }

  return result;
}

async function settle<T>(
  send: () => Promise<{ data?: T; error?: unknown; response: Response }>,
): Promise<{ result: ApiResult<T>; address: string | null }> {
  try {
    const outcome = await send();
    // Empty on a response nothing fetched, which is every one a test builds.
    return { result: toResult(outcome), address: outcome.response.url || null };
  } catch (cause) {
    if (cause instanceof NetworkError) {
      return {
        result: { ok: false, failure: { kind: "network", cause: cause.cause } },
        address: cause.address,
      };
    }
    throw cause;
  }
}

function isProblemBody(value: unknown): value is ProblemBody {
  return typeof value === "object" && value !== null;
}

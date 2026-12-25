import { z } from "zod";

import { ROUTES } from "@/lib/routes";
import { VITALS } from "@/lib/vitals";
import { recordVital } from "@/server/telemetry/metrics";

/** Many times the size of an honest one. */
const MOST_BYTES = 1_000;

/** Fixed sets, so nothing a caller makes up can become a label on a metric. */
const vitalSchema = z.object({
  name: z.enum(VITALS),
  value: z.number().min(0).max(600_000),
  route: z.enum(ROUTES),
});

/**
 * Open to anybody, because the pages it measures are. Refuses other sites by
 * hand: a Server Action compares these two headers and a route does not.
 */
export async function POST(request: Request): Promise<Response> {
  if (!isSameOrigin(request)) return new Response(null, { status: 403 });

  if (Number(request.headers.get("content-length") ?? Infinity) > MOST_BYTES) {
    return new Response(null, { status: 413 });
  }

  const body: unknown = await request.json().catch(() => null);
  const parsed = vitalSchema.safeParse(body);
  if (!parsed.success) return new Response(null, { status: 422 });

  recordVital(parsed.data.name, parsed.data.value, parsed.data.route);
  return new Response(null, { status: 204 });
}

function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  // What the browser asked for, when a proxy stands in between.
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");

  return origin !== null && URL.canParse(origin) && new URL(origin).host === host;
}

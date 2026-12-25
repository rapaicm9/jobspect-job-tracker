import { countUnreadReminders } from "@/features/reminders/server";
import { UpstreamError, verifySession, type SessionState } from "@/server/dal";

/**
 * What the badge polls.
 *
 * A route rather than a Server Action, unlike the other reads the browser asks
 * for. An action's answer carries a fresh render of whatever page is open, which
 * once a minute is a whole screen fetched to move one number. A GET that only
 * reads has nothing for another site to forge.
 */
export async function GET(): Promise<Response> {
  let state: SessionState;
  try {
    state = await verifySession();
  } catch (cause) {
    if (cause instanceof UpstreamError) return new Response(null, { status: 503 });
    throw cause;
  }

  if (state.status !== "active") return new Response(null, { status: 401 });

  const count = await countUnreadReminders(state.session);
  if (count === null) return new Response(null, { status: 503 });

  return Response.json({ count }, { headers: { "cache-control": "no-store" } });
}

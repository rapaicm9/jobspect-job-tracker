import { redirect } from "next/navigation";

import { api } from "@/server/api/client";
import { isLocked } from "@/server/api/is-locked";
import { requireSession } from "@/server/dal";
import { callAuthenticated } from "@/server/session/call";

/**
 * Passes the account's file through, so the token that fetches it stays here.
 *
 * Read whole before anything is sent. Streaming would commit to a 200 while the
 * API could still refuse or stop, and the reader would keep a truncated copy of
 * the one file they are meant to be able to rely on.
 */
export async function GET(): Promise<Response> {
  const session = await requireSession();

  const result = await callAuthenticated<ArrayBuffer>(session, async (init) => {
    const { data, error, response } = await api.GET("/api/v1/account/export", {
      ...init,
      parseAs: "arrayBuffer",
    });

    // The contract describes no body for a file, so the client types it as
    // nothing at all.
    return { data: data as ArrayBuffer | undefined, error, response };
  });

  if (!result.ok) redirect(`/settings?export=${isLocked(result.failure) ? "locked" : "failed"}`);

  const today = new Date().toISOString().slice(0, 10);

  return new Response(result.data, {
    headers: {
      "content-type": "application/json",
      "content-disposition": `attachment; filename="jobspect-export-${today}.json"`,
      "cache-control": "no-store",
    },
  });
}

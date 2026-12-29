import type { Metadata } from "next";
import { headers } from "next/headers";

import { AddApplicationButton } from "@/features/applications";
import { BoardDrag, BoardIntro, ClosedChip, isBoardEmpty, readBoard } from "@/features/board";
import { dropUnknownScope, listCampaigns } from "@/features/campaigns/server";
import { todayInZone } from "@/lib/instants";
import { getAccount, requireSession } from "@/server/dal";

export const metadata: Metadata = { title: "Board — Jobspect" };

export default async function BoardPage({ searchParams }: PageProps<"/board">) {
  // The session check is not a formality: the proxy's redirect is an optimisation
  // that a request carrying any cookie gets past, so this is what actually guards
  // the route.
  await requireSession();

  // Read straight rather than through a parser cache: one value, wanted by one
  // subtree, and threading it is cheaper than a cache nothing else reads.
  const query = await searchParams;
  await dropUnknownScope("/board", query);
  const { campaignId } = query;
  const scope = typeof campaignId === "string" ? campaignId : null;

  // Memoised by the shell layout, so these cost the page nothing. The zone is
  // what decides which day "today" is, and therefore whether a deadline is near.
  const [account, campaigns] = await Promise.all([getAccount(), listCampaigns()]);
  const board = await readBoard({
    campaignId: scope,
    today: todayInZone(account?.timeZoneId ?? null),
    campaigns,
  });

  // The proxy stamps this on the request and Next reads it off the incoming CSP
  // header for its own scripts. The drag needs it too, for the stylesheet it
  // injects when a card is lifted.
  const nonce = (await headers()).get("x-nonce") ?? "";

  const empty = isBoardEmpty(board);

  return (
    // Takes the rest of the screen, so that the columns can.
    <div data-wide className="flex flex-1 flex-col gap-6 max-sm:gap-4">
      <div className="flex flex-wrap items-start justify-between gap-4 max-sm:items-center max-sm:gap-y-2">
        {/* On a phone the title shares its line with the buttons, and the sentence, if
            there is one to say, goes under both. With more room the sentence is what
            wraps, not the buttons. */}
        <div className="min-w-0 flex-1 space-y-2 max-sm:contents">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Board</h1>
          <BoardIntro board={board} scoped={scope !== null} />
        </div>

        <div className="flex items-center gap-2">
          {/* Present even on an empty board: it is the only route to the closed
              applications, and an account whose every application is closed has
              an empty board and somewhere to go. */}
          <ClosedChip closed={board.closed} campaignId={scope} />
          {!empty && <AddApplicationButton campaignId={scope} />}
        </div>
      </div>

      {empty ? (
        <div className="rounded-lg border border-dashed border-border px-6 py-12 text-center">
          <p className="font-medium text-foreground">
            {scope === null ? "No applications yet" : "Nothing in this campaign yet"}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            The ones you record will appear here, in the stage they are sitting at.
          </p>
          <div className="mt-4 flex justify-center">
            <AddApplicationButton campaignId={scope} />
          </div>
        </div>
      ) : (
        <BoardDrag board={board} campaignId={scope} nonce={nonce} />
      )}
    </div>
  );
}

import { Panel, PanelNote } from "@/ui/panel";

import { applications, formatDays, formatShare } from "../format";
import type { Duration, Insights } from "../insights";
import type { Scope } from "../scope";

import { Figure, Figures } from "./figure";
import { ScopeName } from "./scope-name";

/** The sample beside the median, which is what says how far to believe it. */
function from({ samples }: Duration): string | undefined {
  return samples === 0 ? undefined : `from ${applications(samples)}`;
}

/** In a search too short for a percentage, none so far is not the same as 0%. */
function replyFigure({ total, replied, progress }: Insights): { value: string; note?: string } {
  const share = formatShare(replied.share);
  if (share !== null)
    return { value: share, note: `${String(replied.count)} of ${applications(total)}` };
  if (replied.count > 0) return { value: `${String(replied.count)} of ${String(total)}` };

  const waiting = progress.find(({ stage }) => stage === "Applied")?.stillThere ?? null;
  return {
    value: "None yet",
    note: waiting === null || waiting === 0 ? undefined : `${String(waiting)} still waiting`,
  };
}

export function RepliesPanel({ insights, scope }: { insights: Insights; scope: Scope | null }) {
  const { toFirstResponse, toOffer } = insights;

  return (
    <Panel title="Replies" action={<ScopeName scope={scope} />}>
      <div className="flex flex-col gap-4">
        <Figures>
          <Figure name="Got a reply" {...replyFigure(insights)} />
          <Figure
            name="To a first reply"
            value={formatDays(toFirstResponse.days)}
            note={from(toFirstResponse)}
          />
          <Figure name="To an offer" value={formatDays(toOffer.days)} note={from(toOffer)} />
        </Figures>
        <PanelNote>
          A rejection counts as a reply. Being ghosted or withdrawing does not. Times are medians,
          so one very late reply does not move them.
        </PanelNote>
      </div>
    </Panel>
  );
}

import { Panel, PanelNote } from "@/ui/panel";

import { applications, formatDays, formatShare } from "../format";
import type { Duration, Insights } from "../insights";
import type { Scope } from "../scope";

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
        <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-3">
          <Reply name="Got a reply" {...replyFigure(insights)} />
          <Reply
            name="To a first reply"
            value={formatDays(toFirstResponse.days)}
            note={from(toFirstResponse)}
          />
          <Reply name="To an offer" value={formatDays(toOffer.days)} note={from(toOffer)} />
        </dl>
        <PanelNote>
          A rejection counts as a reply. Being ghosted or withdrawing does not. Times are medians,
          so one very late reply does not move them.
        </PanelNote>
      </div>
    </Panel>
  );
}

/** An absent figure is said in words, never as a zero, and keeps its place. */
function Reply({ name, value, note }: { name: string; value: string | null; note?: string }) {
  return (
    <div className="flex flex-col gap-0.5 max-sm:flex-row max-sm:items-baseline max-sm:justify-between max-sm:gap-4">
      <dt className="text-sm text-muted-foreground">{name}</dt>
      <dd className="max-sm:text-right">
        {value === null ? (
          <span className="text-sm text-muted-foreground">Not enough data</span>
        ) : (
          <span className="font-medium text-foreground tabular-nums">{value}</span>
        )}
        {note !== undefined && (
          <span className="block text-xs text-muted-foreground tabular-nums">{note}</span>
        )}
      </dd>
    </div>
  );
}

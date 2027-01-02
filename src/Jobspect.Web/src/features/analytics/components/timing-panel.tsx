import { Panel, PanelNote } from "@/ui/panel";

import { applications, formatDays } from "../format";
import type { Duration, Insights } from "../insights";

import { Figure } from "./figure";

/** The sample beside the median, which is what says how far to believe it. */
function from({ days, samples }: Duration): string | undefined {
  return days === null ? undefined : `from ${applications(samples)}`;
}

export function TimingPanel({ insights }: { insights: Insights }) {
  const { toFirstResponse, toOffer } = insights;

  return (
    <Panel title="Timing">
      <div className="flex flex-col gap-4">
        <dl className="flex flex-col gap-3">
          <Figure
            name="To a first response"
            value={formatDays(toFirstResponse.days)}
            note={from(toFirstResponse)}
          />
          <Figure name="To an offer" value={formatDays(toOffer.days)} note={from(toOffer)} />
        </dl>
        <PanelNote>Medians, so one very late reply does not move them.</PanelNote>
      </div>
    </Panel>
  );
}

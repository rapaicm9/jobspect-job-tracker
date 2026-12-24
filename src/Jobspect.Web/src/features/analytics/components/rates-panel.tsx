import { Panel, PanelNote } from "@/ui/panel";

import { applications, formatShare } from "../format";
import type { Insights } from "../insights";

import { Figure } from "./figure";

export function RatesPanel({ rates, total }: { rates: Insights["rates"]; total: number }) {
  const of = `of ${applications(total)}`;

  return (
    <Panel title="Rates">
      <div className="flex flex-col gap-4">
        <dl className="flex flex-col gap-3">
          <Figure name="Got a response" value={formatShare(rates.response)} note={of} />
          <Figure name="Reached an interview" value={formatShare(rates.interview)} note={of} />
          <Figure name="Reached an offer" value={formatShare(rates.offer)} note={of} />
        </dl>
        <PanelNote>
          A rejection counts as a response. Being ghosted or withdrawing does not.
        </PanelNote>
      </div>
    </Panel>
  );
}

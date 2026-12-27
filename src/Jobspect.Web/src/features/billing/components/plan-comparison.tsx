import { ENTITLEMENTS } from "@/lib/enums";
import { Panel, type PanelProps } from "@/ui/panel";

import { CAPABILITIES } from "../capabilities";

const FREE = [
  "Unlimited applications, with the board, list and timeline",
  "Companies, contacts, interviews and notes",
  "Reminders for interviews, deadlines and offer decisions",
  "A count of applications at each stage",
  "One campaign, which holds one job search",
  "Delete your account and everything in it at any time",
];

export interface PlanComparisonProps extends Pick<PanelProps, "level" | "titleSize"> {
  freeTitle: string;
  proTitle: string;
}

/**
 * What each plan holds, in the one place it is written down.
 *
 * One above the other, because Pro is added to what is there already. Side by
 * side they read as two things to choose between.
 */
export function PlanComparison({ freeTitle, proTitle, ...heading }: PlanComparisonProps) {
  return (
    <div className="flex flex-col gap-6">
      <Panel title={freeTitle} {...heading}>
        <ul className="grid list-disc gap-x-8 gap-y-2 pl-5 text-sm text-foreground sm:grid-cols-2">
          {FREE.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </Panel>

      <Panel title={proTitle} {...heading}>
        <dl className="grid gap-x-8 gap-y-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
          {ENTITLEMENTS.map((entitlement) => (
            <div key={entitlement}>
              <dt className="font-medium text-foreground">{CAPABILITIES[entitlement].name}</dt>
              <dd className="text-pretty text-muted-foreground">
                {CAPABILITIES[entitlement].adds}
              </dd>
            </div>
          ))}
        </dl>
      </Panel>
    </div>
  );
}

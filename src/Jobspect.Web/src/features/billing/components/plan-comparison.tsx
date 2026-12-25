import { ENTITLEMENTS } from "@/lib/enums";
import { Panel } from "@/ui/panel";

import { CAPABILITIES } from "../capabilities";

const FREE = [
  "Unlimited applications, with the board, list and timeline",
  "Interviews, contacts and notes",
  "Reminders for interviews and deadlines",
  "Your pipeline at a glance",
];

export interface PlanComparisonProps {
  freeTitle: string;
  proTitle: string;
}

/** What each plan holds, in the one place it is written down. */
export function PlanComparison({ freeTitle, proTitle }: PlanComparisonProps) {
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Panel title={freeTitle}>
        <ul className="list-disc space-y-2 pl-5 text-sm text-foreground">
          {FREE.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </Panel>

      <Panel title={proTitle}>
        <dl className="flex flex-col gap-3 text-sm">
          {ENTITLEMENTS.map((entitlement) => (
            <div key={entitlement}>
              <dt className="font-medium text-foreground">{CAPABILITIES[entitlement].name}</dt>
              <dd className="text-muted-foreground">{CAPABILITIES[entitlement].adds}</dd>
            </div>
          ))}
        </dl>
      </Panel>
    </div>
  );
}

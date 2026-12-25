import { formatDate } from "@/lib/dates";
import { ENTITLEMENTS } from "@/lib/enums";
import { todayInZone } from "@/lib/instants";
import type { Plan } from "@/server/dal";
import { Panel, PanelNote } from "@/ui/panel";

import { CAPABILITIES } from "../capabilities";

import { UnlockButton } from "./unlock-button";

const FREE = [
  "Unlimited applications, with the board, list and timeline",
  "Interviews, contacts and notes",
  "Reminders for interviews and deadlines",
  "Your pipeline at a glance",
];

export interface PlanPanelProps {
  plan: Plan;
  timeZoneId: string | null;
}

export function PlanPanel({ plan, timeZoneId }: PlanPanelProps) {
  const since =
    plan.updatedAt === null ? null : formatDate(todayInZone(timeZoneId, plan.updatedAt.getTime()));

  return (
    <>
      <Panel title="Your plan">
        <div className="flex flex-col gap-3">
          {/* A tier this build does not know is neither, and offering to sell
              Pro to an account that may already have more would be worse than
              admitting it. */}
          <p className="text-2xl font-semibold text-foreground">{plan.tier ?? "Unknown"}</p>

          {plan.tier === "Pro" && (
            <PanelNote>
              {since === null ? "Unlocked for good." : `Unlocked for good on ${since}.`}
            </PanelNote>
          )}

          {plan.tier === "Free" && (
            <>
              <PanelNote>
                Pro is a single unlock that does not expire. No payment is taken while Jobspect has
                no payment provider connected.
              </PanelNote>
              <UnlockButton />
            </>
          )}

          {plan.tier === null && (
            <PanelNote>This version of the app does not recognise your plan.</PanelNote>
          )}
        </div>
      </Panel>

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="In every account">
          <ul className="list-disc space-y-2 pl-5 text-sm text-foreground">
            {FREE.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </Panel>

        <Panel title={plan.tier === "Pro" ? "Included in your Pro plan" : "Added by Pro"}>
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
    </>
  );
}

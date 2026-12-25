import { formatDate } from "@/lib/dates";
import { todayInZone } from "@/lib/instants";
import type { Plan } from "@/server/dal";
import { Panel, PanelNote } from "@/ui/panel";

import { PlanComparison } from "./plan-comparison";
import { UnlockButton } from "./unlock-button";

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

      <PlanComparison
        freeTitle="In every account"
        proTitle={plan.tier === "Pro" ? "Included in your Pro plan" : "Added by Pro"}
      />
    </>
  );
}

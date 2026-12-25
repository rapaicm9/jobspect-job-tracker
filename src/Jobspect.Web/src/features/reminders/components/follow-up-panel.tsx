import { UpgradePrompt } from "@/features/billing";
import { Panel, PanelNote, PanelUnavailable } from "@/ui/panel";

import type { FollowUpRuleRead } from "../queries/read-follow-up-rule";

import { FollowUpForm, TurnOffFollowUps } from "./follow-up-controls";

export interface FollowUpPanelProps {
  read: FollowUpRuleRead;
  canSet: boolean;
}

/**
 * Setting the rule is paid; seeing it and turning it off never are, or an
 * account that lost the plan would hold an automation it could not stop.
 */
export function FollowUpPanel({ read, canSet }: FollowUpPanelProps) {
  if (read.kind === "failed") {
    return (
      <Panel title="Automatic follow-ups">
        <PanelUnavailable subject="Your follow-up rule" />
      </Panel>
    );
  }

  const { days } = read;

  return (
    <Panel title="Automatic follow-ups" action={days === null ? undefined : <TurnOffFollowUps />}>
      <div className="flex flex-col gap-4">
        <p className="text-foreground">
          {days === null ? "Off" : `On, after ${days === 1 ? "1 day" : `${String(days)} days`}`}
        </p>
        <PanelNote>
          Reminds you, once and in the morning, about an application still at Applied after this
          long. Applications you have already recorded count too.
        </PanelNote>
        {canSet ? (
          // Keyed, so turning it off puts the form back to its starting offer.
          <FollowUpForm key={days === null ? "off" : "on"} days={days} />
        ) : (
          <UpgradePrompt entitlement="FollowUpRules" />
        )}
      </div>
    </Panel>
  );
}

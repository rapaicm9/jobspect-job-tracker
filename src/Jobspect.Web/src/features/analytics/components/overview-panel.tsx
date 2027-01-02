import { isActiveStage } from "@/lib/enums";
import { cn } from "@/lib/utils";
import { FiguresTable } from "@/ui/charts/chart-frame";
import { BarRows } from "@/ui/charts/bar-rows";
import { Panel, PanelNote, PanelUnavailable } from "@/ui/panel";

import { applications } from "../format";
import { endedHref, openHref } from "../links";
import { describeUnplaced, toGroups, type StageCount, type StageGroup } from "../pipeline";
import type { OverviewRead } from "../queries/read-overview";
import type { Scope } from "../scope";
import { STAGE_FILL } from "../stage-fill";

import { FigureLink } from "./figure-link";
import { ScopeName } from "./scope-name";

const TITLE = "Where applications are now";

export interface OverviewPanelProps {
  read: OverviewRead;
  scope: Scope | null;
  /** False when something else on the page failed too. */
  isAlone?: boolean;
}

export function OverviewPanel({ read, scope, isAlone }: OverviewPanelProps) {
  if (read.kind === "failed") {
    return (
      <Panel title={TITLE}>
        <PanelUnavailable subject="The stage counts" isAlone={isAlone} />
      </Panel>
    );
  }

  const { overview } = read;
  const campaignId = scope?.id ?? null;
  const { open, closed, unknown } = toGroups(overview);
  // One scale for both, or four offers would be drawn as long as thirty rejections.
  const max = Math.max(1, ...overview.stages.map(({ count }) => count));

  return (
    <Panel title={TITLE} action={<ScopeName scope={scope} />}>
      <div className="flex flex-col gap-4">
        <div className="grid gap-x-8 gap-y-4 lg:grid-cols-2">
          <Group
            name="open"
            href={openHref(campaignId)}
            group={open}
            max={max}
            campaignId={campaignId}
          />
          <Group
            name="closed"
            href={endedHref(campaignId)}
            group={closed}
            max={max}
            campaignId={campaignId}
            className="border-border max-lg:border-t max-lg:pt-4"
          />
        </div>

        {unknown > 0 && (
          <PanelNote>{applications(unknown)} at a stage this version does not know.</PanelNote>
        )}
        {overview.unplaced > 0 && <PanelNote>{describeUnplaced(overview.unplaced)}</PanelNote>}

        <FiguresTable
          caption="Applications by stage"
          columns={["Stage", "Applications"]}
          rows={overview.stages.map(({ stage, count }) => ({
            key: stage,
            cells: [stage, String(count)],
          }))}
        />
      </div>
    </Panel>
  );
}

interface GroupProps {
  name: "open" | "closed";
  href: string;
  group: StageGroup;
  max: number;
  campaignId: string | null;
  className?: string;
}

function Group({ name, href, group, max, campaignId, className }: GroupProps) {
  const title = `${String(group.count)} ${name}`;

  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <h3 className="flex min-h-(--target-min) items-center text-sm font-medium text-foreground tabular-nums">
        {group.count === 0 ? title : <FigureLink href={href}>{title}</FigureLink>}
      </h3>

      <BarRows
        max={max}
        rows={group.stages.map((stage) => ({
          id: stage.stage,
          name: <StageName {...stage} campaignId={campaignId} />,
          value: stage.count,
          done: stage.count,
          fill: STAGE_FILL[stage.stage],
        }))}
      />
    </div>
  );
}

function StageName({ stage, count, campaignId }: StageCount & { campaignId: string | null }) {
  if (count === 0 || stage === "Unknown") {
    return <span className="text-muted-foreground">{stage}</span>;
  }

  return (
    <FigureLink
      href={isActiveStage(stage) ? openHref(campaignId, stage) : endedHref(campaignId, [stage])}
    >
      {stage}
      <span className="sr-only">, {applications(count)}</span>
    </FigureLink>
  );
}

import { isActiveStage } from "@/lib/enums";
import { cn } from "@/lib/utils";
import { FiguresTable } from "@/ui/charts/chart-frame";
import { Bars } from "@/ui/charts/charts";
import { Panel, PanelNote, PanelUnavailable } from "@/ui/panel";

import { applications } from "../format";
import { endedHref, openHref } from "../links";
import {
  describeGroup,
  describeUnplaced,
  toGroups,
  type StageCount,
  type StageGroup,
} from "../pipeline";
import type { OverviewRead } from "../queries/read-overview";
import type { Scope } from "../scope";
import { STAGE_FILL } from "../stage-fill";

import { FigureLink } from "./figure-link";
import { ScopeName } from "./scope-name";

const TITLE = "Where applications are now";

export function OverviewPanel({ read, scope }: { read: OverviewRead; scope: Scope | null }) {
  if (read.kind === "failed") {
    return (
      <Panel title={TITLE}>
        <PanelUnavailable subject="The stage counts" />
      </Panel>
    );
  }

  const { overview } = read;

  if (overview.total === 0) {
    return (
      <Panel title={TITLE} action={<ScopeName scope={scope} />}>
        <PanelNote>Nothing recorded yet. Your stages will be counted here.</PanelNote>
      </Panel>
    );
  }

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
      <h3 className="text-sm font-medium text-foreground tabular-nums">
        {group.count === 0 ? title : <FigureLink href={href}>{title}</FigureLink>}
      </h3>

      <div className="grid grid-cols-[4.75rem_1fr] gap-x-2">
        {/* The names are text rather than part of the drawing, so that they can be
            pressed. Each is as tall as the bar beside it. */}
        <ul className="text-sm">
          {group.stages.map((stage) => (
            <li key={stage.stage} className="flex h-8 pointer-coarse:h-11">
              <StageName {...stage} campaignId={campaignId} />
            </li>
          ))}
        </ul>

        <div
          role="img"
          aria-label={`Applications that are ${name}: ${describeGroup(group)}`}
          className="relative"
        >
          <div className="absolute inset-0">
            <Bars
              unnamed
              max={max}
              data={group.stages.map(({ stage, count }) => ({
                id: stage,
                label: stage,
                value: count,
                valueLabel: String(count),
                fill: STAGE_FILL[stage],
              }))}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

function StageName({ stage, count, campaignId }: StageCount & { campaignId: string | null }) {
  if (count === 0 || stage === "Unknown") {
    return <span className="self-center text-muted-foreground">{stage}</span>;
  }

  return (
    <FigureLink
      href={isActiveStage(stage) ? openHref(campaignId, stage) : endedHref(campaignId, [stage])}
      className="w-full"
    >
      {stage}
      <span className="sr-only">, {applications(count)}</span>
    </FigureLink>
  );
}

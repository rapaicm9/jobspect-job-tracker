import type { ActiveStage } from "@/lib/enums";
import { cn } from "@/lib/utils";
import { BarRows } from "@/ui/charts/bar-rows";
import { Panel } from "@/ui/panel";
import { StageChip } from "@/ui/stage-chip";

import { applications, formatDays } from "../format";
import type { Duration } from "../insights";
import { endedHref, openHref } from "../links";
import {
  describeStall,
  findStall,
  reachedWithShare,
  skippedAStage,
  STOPS,
  type EndedCount,
  type StageProgress,
} from "../progress";
import type { Scope } from "../scope";
import { STAGE_FILL, STAGE_TINT } from "../stage-fill";

import { FigureLink } from "./figure-link";
import { ScopeName } from "./scope-name";

export interface ProgressPanelProps {
  steps: StageProgress[];
  scope: Scope | null;
  /** How long applications typically spend at each stage they have left. */
  times: Partial<Record<ActiveStage, Duration>>;
}

export function ProgressPanel({ steps, scope, times }: ProgressPanelProps) {
  const stall = findStall(steps);
  const campaignId = scope?.id ?? null;

  return (
    <Panel title="How far applications got" action={<ScopeName scope={scope} />}>
      <figure className="flex flex-col gap-5">
        <figcaption className="flex flex-col items-start gap-1">
          <span className="text-lg font-semibold tracking-tight text-balance text-foreground sm:text-2xl">
            {describeStall(steps, stall)}
          </span>
          {stall !== null && (
            <FigureLink
              href={endedHref(campaignId, STOPS, stall.stage)}
              className="text-sm whitespace-normal"
            >
              See the {stall.stopped} that stopped
            </FigureLink>
          )}
        </figcaption>

        <BarRows
          tall
          rows={steps.map((step) => ({
            id: step.stage,
            name: step.stage,
            value: reachedWithShare(step),
            done: step.wentFurther,
            open: step.stillThere,
            stopped: step.stopped,
            rest: step.left,
            fill: STAGE_FILL[step.stage],
            tint: STAGE_TINT[step.stage],
            restFill: "var(--outcome-withdrawn)",
            marked: step.stage === stall?.stage,
          }))}
        />

        {/* What each part of a bar comes to, and the key to them. */}
        <ul
          aria-label="What became of them at each stage"
          className="grid divide-y divide-border border-t border-border text-sm lg:grid-cols-[auto_auto_auto_auto_1fr_auto] lg:gap-x-5"
        >
          {steps.map((step) => (
            <Step
              key={step.stage}
              step={step}
              time={times[step.stage] ?? null}
              campaignId={campaignId}
            />
          ))}
        </ul>

        {/* Room for the second line with or without the sentence that makes one, so that
            the panels under this do not move when it turns out to be there. */}
        <p className="text-sm text-muted-foreground lg:min-h-10">
          {steps.some(({ share }) => share !== null) &&
            "Percentages are of everything you applied to. "}
          {skippedAStage(steps) &&
            "Some applications skipped a stage, so a later one can have more than the one before. "}
          Times are medians, and leave out ghosted applications, which end on the day you marked
          them.
        </p>
      </figure>
    </Panel>
  );
}

interface StepProps {
  step: StageProgress;
  time: Duration | null;
  campaignId: string | null;
}

function Step({ step, time, campaignId }: StepProps) {
  const { stage, reached, wentFurther, stillThere, stopped, ended } = step;
  const isOffer = stage === "Offer";

  return (
    // The same columns in every row from 1024px, so that a count can be read down
    // the stages as well as across.
    <li className="flex flex-col gap-y-1.5 py-2.5 tabular-nums lg:col-span-full lg:grid lg:grid-cols-subgrid lg:items-center">
      <span className="font-medium text-foreground">{stage}</span>

      {reached === 0 ? (
        <span className="text-muted-foreground lg:col-span-5">None got here yet.</span>
      ) : (
        <>
          <span className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-foreground lg:contents">
            <Part swatch={cn(SOLID[stage])}>
              {wentFurther} {isOffer ? "accepted" : "went further"}
            </Part>
            <Part swatch={cn("border", TINTED[stage])}>
              {stillThere === 0 ? (
                "0 still waiting"
              ) : (
                <FigureLink href={openHref(campaignId, stage)}>
                  {stillThere} still waiting<span className="sr-only"> at {stage}</span>
                </FigureLink>
              )}
            </Part>
            <Part swatch="border border-border-strong">{stopped} stopped</Part>
            <span className="flex flex-wrap items-center gap-x-4 gap-y-1.5 empty:max-lg:hidden">
              {ended.map(({ outcome, count }) => (
                <Ended
                  key={outcome}
                  outcome={outcome}
                  count={count}
                  stage={stage}
                  campaignId={campaignId}
                />
              ))}
            </span>
          </span>

          <span className="text-muted-foreground lg:text-right">{describeTime(time)}</span>
        </>
      )}
    </li>
  );
}

interface EndedProps extends EndedCount {
  stage: ActiveStage;
  campaignId: string | null;
}

function Ended({ outcome, count, stage, campaignId }: EndedProps) {
  if (outcome === "Unknown") {
    return (
      <span className="flex items-center gap-1.5">
        <StageChip stage={outcome} />
        {count}
      </span>
    );
  }

  return (
    // The line goes under the count alone. Through a chip it reads as struck out.
    <FigureLink href={endedHref(campaignId, [outcome], stage)} className="group/ended no-underline">
      <StageChip stage={outcome} />
      <span className="underline decoration-border-strong underline-offset-4 group-hover/ended:decoration-foreground">
        {count}
      </span>
      <span className="sr-only"> at {stage}</span>
    </FigureLink>
  );
}

function describeTime(time: Duration | null): string {
  const days = formatDays(time?.days ?? null);
  if (time === null || days === null) return "No typical time yet";

  return `Usually ${days.toLowerCase()}, from ${applications(time.samples)}`;
}

/** Whole class strings, because Tailwind reads the source for literals. */
const SOLID: Record<ActiveStage, string> = {
  Applied: "bg-stage-applied",
  Screening: "bg-stage-screening",
  Interview: "bg-stage-interview",
  Offer: "bg-stage-offer",
};

const TINTED: Record<ActiveStage, string> = {
  Applied: "border-stage-applied bg-stage-applied-surface",
  Screening: "border-stage-screening bg-stage-screening-surface",
  Interview: "border-stage-interview bg-stage-interview-surface",
  Offer: "border-stage-offer bg-stage-offer-surface",
};

function Part({ swatch, children }: { swatch: string; children: React.ReactNode }) {
  return (
    <span className="flex items-center gap-1.5 whitespace-nowrap">
      <span
        aria-hidden="true"
        className={cn("size-3 shrink-0 rounded-xs forced-color-adjust-none print-exact", swatch)}
      />
      {children}
    </span>
  );
}

import type { ActiveStage } from "@/lib/enums";
import { cn } from "@/lib/utils";
import { SplitBars } from "@/ui/charts/charts";
import { Panel, PanelNote } from "@/ui/panel";
import { StageChip } from "@/ui/stage-chip";

import { applications, formatDays } from "../format";
import type { Duration } from "../insights";
import {
  describeProgress,
  describeStall,
  findStall,
  reachedWithShare,
  type StageProgress,
} from "../progress";
import { STAGE_FILL, STAGE_TINT } from "../stage-fill";

export interface ProgressPanelProps {
  steps: StageProgress[];
  /** How long applications typically spend at each stage they have left. */
  times: Partial<Record<ActiveStage, Duration>>;
}

export function ProgressPanel({ steps, times }: ProgressPanelProps) {
  const stall = findStall(steps);

  return (
    <Panel title="How far applications got">
      <figure className="flex flex-col gap-4">
        <figcaption className="text-base font-medium text-pretty text-foreground">
          {describeStall(steps, stall)}
        </figcaption>

        <div role="img" aria-label={describeProgress(steps)}>
          <SplitBars
            tall
            labelWidth={76}
            valueWidth={88}
            data={steps.map((step) => ({
              id: step.stage,
              label: step.stage,
              valueLabel: reachedWithShare(step),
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
        </div>

        {/* Every figure in the chart, in words, and the key to its parts. */}
        <ul
          aria-label="What became of them at each stage"
          className="grid divide-y divide-border border-t border-border text-sm lg:grid-cols-[auto_auto_auto_auto_1fr_auto] lg:gap-x-5"
        >
          {steps.map((step) => (
            <Step key={step.stage} step={step} time={times[step.stage] ?? null} />
          ))}
        </ul>

        <PanelNote>
          Percentages are of everything applied to, and an application can skip a stage. Times are
          medians. They leave out ghosted applications, which end on the day you marked them.
        </PanelNote>
      </figure>
    </Panel>
  );
}

function Step({ step, time }: { step: StageProgress; time: Duration | null }) {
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
            <Part swatch={cn("border", TINTED[stage])}>{stillThere} still waiting</Part>
            <Part swatch="border border-border-strong">{stopped} stopped</Part>
            <span className="flex flex-wrap items-center gap-x-4 gap-y-1.5 empty:max-lg:hidden">
              {ended.map(({ outcome, count }) => (
                <span key={outcome} className="flex items-center gap-1.5">
                  <StageChip stage={outcome} />
                  {count}
                </span>
              ))}
            </span>
          </span>

          <span className="text-muted-foreground lg:text-right">{describeTime(time)}</span>
        </>
      )}
    </li>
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
      <span aria-hidden="true" className={cn("size-3 shrink-0 rounded-xs", swatch)} />
      {children}
    </span>
  );
}

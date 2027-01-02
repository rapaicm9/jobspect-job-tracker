import { Corners } from "@/ui/corners";
import { StageChip } from "@/ui/stage-chip";
import { formatDate, formatDaysAgo } from "@/lib/dates";
import { ACTIVE_STAGES, type ActiveStage } from "@/lib/enums";
import { todayInZone } from "@/lib/instants";
import { cn } from "@/lib/utils";

// Pictures of the product's own screens, with one invented job search in them.
// The same 24 applications throughout, so the three can be checked against each
// other: twelve are on the board, and the chart says what became of the rest.

interface PictureProps {
  /** Read out as one image, so that nobody listens to a stranger's job search. */
  label: string;
  className?: string;
  children: React.ReactNode;
}

function Picture({ label, className, children }: PictureProps) {
  return (
    <div role="img" aria-label={label} className={cn("w-full", className)}>
      <div aria-hidden="true">{children}</div>
    </div>
  );
}

const DAY = 86_400_000;

/** Counted from today, so that no picture ever shows a day long gone. */
function inDays(days: number): string {
  return formatDate(todayInZone(null, Date.now() + days * DAY)) ?? "";
}

function daysAgo(days: number): string {
  const today = todayInZone(null);
  return formatDaysAgo(todayInZone(null, Date.now() - days * DAY), today) ?? "";
}

interface Card {
  role: string;
  company: string;
  /** Days since it was applied to. */
  age: number;
}

const DUE: Card = { role: "Data Analyst", company: "Corvane", age: 2 };
const INTERVIEWING: Card = { role: "Project Manager", company: "Oakmere Council", age: 20 };

const BOARD: Record<ActiveStage, Card[]> = {
  Applied: [
    { role: "Marketing Assistant", company: "Larkfield", age: 1 },
    DUE,
    { role: "Ward Nurse", company: "Riverside Clinic", age: 4 },
    { role: "Backend Engineer", company: "Pinepoint", age: 6 },
    { role: "Office Manager", company: "Halden Group", age: 9 },
    { role: "Accountant", company: "Alder & Co", age: 13 },
  ],
  Screening: [
    { role: "Customer Support Lead", company: "Tidewell", age: 11 },
    { role: "Frontend Engineer", company: "Brightloom", age: 14 },
    { role: "Warehouse Supervisor", company: "Norvik Freight", age: 18 },
  ],
  Interview: [INTERVIEWING, { role: "Graphic Designer", company: "Studio Fennel", age: 24 }],
  Offer: [{ role: "Primary Teacher", company: "Elmbrook School", age: 33 }],
};

function BoardCard({ card }: { card: Card }) {
  const due = card === DUE;

  return (
    <div className={cn("relative rounded-lg border border-border bg-card p-2.5", due && "my-1.5")}>
      {/* The rest of the board is quieter rather than fainter, so all of it can
          still be read. */}
      <p className={cn("text-sm font-medium", due ? "text-foreground" : "text-muted-foreground")}>
        {card.role}
      </p>
      <p className="mt-0.5 text-xs text-muted-foreground">{card.company}</p>
      <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        Applied {daysAgo(card.age)}
        {due && (
          <span className="inline-flex h-5 items-center rounded-4xl bg-muted px-2 font-medium whitespace-nowrap text-foreground">
            Closes in 3 days
          </span>
        )}
      </div>

      {due && (
        <Corners
          arm="size-5"
          className="-inset-1.5 text-primary delay-300 duration-(--duration-slow) ease-(--ease-out) animate-in fade-in-0 fill-mode-backwards zoom-in-110"
        />
      )}
    </div>
  );
}

export function BoardPicture() {
  return (
    <Picture
      label="A board of twelve applications: six applied, three in screening, two at interview and one offer. One of them, for a data analyst, closes in three days."
      className="relative px-4 pt-5 sm:px-6"
    >
      <Corners arm="size-8" className="inset-0 text-border-strong" />

      {/* A frame shows part of what is there. The longest column runs out of the
          bottom of this one, and on a phone the later stages out of its side. */}
      <div className="h-104 overflow-hidden mask-b-from-65% max-md:-mr-4 max-md:mask-r-from-75%">
        <div className="flex gap-4 px-1.5 md:grid md:grid-cols-4">
          {ACTIVE_STAGES.map((stage) => (
            <div key={stage} className="flex w-44 shrink-0 flex-col gap-3 sm:w-52 md:w-auto">
              <div className="flex items-baseline justify-between gap-2 border-b border-border pb-2">
                <p className="text-sm font-semibold tracking-tight text-foreground">{stage}</p>
                <p className="text-xs text-muted-foreground tabular-nums">{BOARD[stage].length}</p>
              </div>
              <div className="flex flex-col gap-1.5">
                {BOARD[stage].map((card) => (
                  <BoardCard key={card.role} card={card} />
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </Picture>
  );
}

export function RemindersPicture() {
  const interview = `Interview on ${inDays(0)}, 10:00`;
  // Each at the hour it comes, and the one interview both times it is due.
  const days = [
    {
      day: "Today",
      reminders: [
        { at: "11:00", what: `Application deadline on ${inDays(3)}`, card: DUE },
        { at: "09:00", what: interview, card: INTERVIEWING },
      ],
    },
    { day: inDays(-1), reminders: [{ at: "11:00", what: interview, card: INTERVIEWING }] },
  ];

  return (
    <Picture label="Reminders by day. Today at 11:00, an application deadline in three days, and at 09:00 an interview at 10:00. The day before at 11:00, the same interview.">
      <div className="flex flex-col gap-4">
        {days.map(({ day, reminders }) => (
          <div key={day} className="flex flex-col gap-2">
            <p className="text-sm font-medium text-muted-foreground">{day}</p>
            <div className="divide-y divide-border-strong/40 rounded-lg border border-border bg-card">
              {reminders.map(({ at, what, card }) => (
                <div key={at} className="space-y-1 p-4">
                  <p className="text-sm font-medium text-foreground">{what}</p>
                  <p className="text-sm text-muted-foreground">
                    <span className="tabular-nums">{at}</span> · {card.role} at {card.company}
                  </p>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </Picture>
  );
}

// Widths as classes, because the content security policy refuses a style. The
// parts of a bar share out its width by their counts.
const REACHED = [
  {
    stage: "Applied",
    value: "24 (100%)",
    width: "w-full",
    further: "grow-11 bg-stage-applied",
    waiting: "grow-6 border-stage-applied bg-stage-applied-surface",
    stopped: 7,
  },
  {
    stage: "Screening",
    value: "11 (46%)",
    width: "w-11/24",
    further: "grow-6 bg-stage-screening",
    waiting: "grow-3 border-stage-screening bg-stage-screening-surface",
    ended: "grow-2 border-border-strong",
  },
  {
    stage: "Interview",
    value: "6 (25%)",
    width: "w-6/24",
    further: "grow-2 bg-stage-interview",
    waiting: "grow-2 border-stage-interview bg-stage-interview-surface",
    ended: "grow-2 border-border-strong",
  },
  {
    stage: "Offer",
    value: "2 (8%)",
    width: "w-2/24",
    waiting: "grow-1 border-stage-offer bg-stage-offer-surface",
    ended: "grow-1 border-transparent bg-outcome-withdrawn",
  },
];

const ENDED = [
  { stage: "Rejected", count: 4 },
  { stage: "Ghosted", count: 7 },
  { stage: "Withdrawn", count: 1 },
] as const;

function Key({ className, children }: { className: string; children: React.ReactNode }) {
  return (
    <span className="flex items-center gap-2">
      <span className={cn("size-3 shrink-0 rounded-xs border", className)} />
      {children}
    </span>
  );
}

export function FunnelPicture() {
  return (
    <Picture
      label="A chart of 24 applications: 11 reached screening, 6 an interview and 2 an offer. Applied is where the search stalls: 7 of 18 stopped there, and 6 more are still waiting. Altogether 12 are still waiting, 4 were rejected, 7 were ghosted and 1 was withdrawn."
      className="rounded-lg border border-border bg-card p-4 sm:p-6"
    >
      <p className="mb-4 font-medium text-pretty text-foreground md:mb-5 md:text-lg">
        Applied is where the search stalls: 7 of 18 stopped there. 6 more are still waiting.
      </p>

      <div className="flex flex-col gap-2 text-sm text-foreground md:text-base">
        {REACHED.map(({ stage, value, width, further, waiting, stopped, ended }) => (
          <div key={stage} className="flex items-center gap-2 sm:gap-4">
            <span className="w-18 shrink-0 md:w-24">{stage}</span>
            <div className="h-9 min-w-0 flex-1 md:h-12">
              <div className={cn("flex h-full gap-0.5", width)}>
                {/* A high contrast theme drops every background but its own colours. */}
                {further !== undefined && (
                  <div
                    className={cn("basis-0 rounded-xs forced-colors:bg-[CanvasText]", further)}
                  />
                )}
                <div className={cn("basis-0 rounded-xs border", waiting)} />
                {ended !== undefined && <div className={cn("basis-0 rounded-xs border", ended)} />}
                {stopped !== undefined && (
                  <div className="relative ml-0.5 flex grow-7 basis-0 items-center justify-center font-semibold md:text-2xl md:tracking-tight">
                    <Corners arm="size-3.5 md:size-5" className="inset-0 text-primary" />
                    {stopped}
                  </div>
                )}
              </div>
            </div>
            <span className="w-17 shrink-0 text-right tabular-nums md:w-20">{value}</span>
          </div>
        ))}
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-border-strong/40 pt-4 text-sm text-foreground tabular-nums">
        <Key className="border-stage-applied bg-stage-applied">Went further</Key>
        <Key className="border-stage-applied bg-stage-applied-surface">12 still waiting</Key>
        <Key className="border-border-strong">11 stopped</Key>
        {ENDED.map(({ stage, count }) => (
          <span key={stage} className="flex items-center gap-2">
            <StageChip stage={stage} />
            {count}
          </span>
        ))}
      </div>
    </Picture>
  );
}

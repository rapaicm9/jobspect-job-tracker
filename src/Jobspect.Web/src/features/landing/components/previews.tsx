import { StageChip } from "@/features/applications";
import { ACTIVE_STAGES, type ActiveStage } from "@/lib/enums";
import { cn } from "@/lib/utils";

/**
 * A picture made of the product's own parts, with invented applications in it.
 *
 * Read out as one image: a visitor listening to the page should hear what it
 * shows, and not a job search belonging to nobody.
 */
function Picture({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div
      role="img"
      aria-label={label}
      className="w-full overflow-hidden rounded-lg border border-border bg-card p-4"
    >
      {children}
    </div>
  );
}

const CARDS: Record<ActiveStage, { role: string; company: string }[]> = {
  Applied: [
    { role: "Backend Engineer", company: "Northwind" },
    { role: "Platform Engineer", company: "Fabrikam" },
  ],
  Screening: [{ role: "Product Engineer", company: "Contoso" }],
  Interview: [{ role: "Frontend Engineer", company: "Tailspin" }],
  Offer: [{ role: "Full-stack Engineer", company: "Litware" }],
};

export function BoardPicture() {
  return (
    <Picture label="A board with applications in four columns: Applied, Screening, Interview and Offer.">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {ACTIVE_STAGES.map((stage) => (
          <div key={stage} className="flex flex-col gap-2">
            <StageChip stage={stage} />
            {CARDS[stage].map(({ role, company }) => (
              <div key={role} className="rounded-md border border-border bg-background p-3">
                <p className="text-sm font-medium text-foreground">{role}</p>
                <p className="text-xs text-muted-foreground">{company}</p>
              </div>
            ))}
          </div>
        ))}
      </div>
    </Picture>
  );
}

const REMINDERS = [
  { what: "Interview on 12 May 2027, 10:00", who: "Frontend Engineer at Tailspin" },
  { what: "Application deadline on 14 May 2027", who: "Data Engineer at Proseware" },
  { what: "Offer decision due on 20 May 2027", who: "Full-stack Engineer at Litware" },
];

export function RemindersPicture() {
  return (
    <Picture label="Three reminders: an interview, an application deadline and an offer waiting for a decision.">
      <ul className="divide-y divide-border">
        {REMINDERS.map(({ what, who }) => (
          <li key={what} className="py-3 first:pt-0 last:pb-0">
            <p className="text-sm font-medium text-foreground">{what}</p>
            <p className="text-sm text-muted-foreground">{who}</p>
          </li>
        ))}
      </ul>
    </Picture>
  );
}

// Widths as classes, because the content security policy refuses a style.
const FUNNEL = [
  { stage: "Applied", count: 24, width: "w-full", fill: "bg-stage-applied" },
  { stage: "Screening", count: 12, width: "w-1/2", fill: "bg-stage-screening" },
  { stage: "Interview", count: 6, width: "w-1/4", fill: "bg-stage-interview" },
  { stage: "Offer", count: 2, width: "w-1/12", fill: "bg-stage-offer" },
];

export function FunnelPicture() {
  return (
    <Picture label="A chart of 24 applications: 12 reached screening, 6 an interview and 2 an offer.">
      <div className="flex flex-col gap-3">
        {FUNNEL.map(({ stage, count, width, fill }) => (
          <div key={stage}>
            <div className="mb-1 flex justify-between text-sm">
              <span className="text-foreground">{stage}</span>
              <span className="text-muted-foreground tabular-nums">{count}</span>
            </div>
            <div className={cn("h-3 rounded-sm", width, fill)} />
          </div>
        ))}
      </div>
    </Picture>
  );
}

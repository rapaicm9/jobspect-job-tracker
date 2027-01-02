import { cn } from "@/lib/utils";
import { RefreshButton } from "@/ui/refresh-button";

/**
 * The container a region of a screen sits in, and the one place the "this could
 * not be read" state is worded.
 */

export interface PanelProps {
  title: string;
  /** 3 for a panel inside a section that has a heading of its own. */
  level?: 2 | 3;
  /** Larger where what is inside is in bold too, and would read as its equal. */
  titleSize?: "sm" | "lg";
  /** A control belonging to the panel rather than to anything inside it. */
  action?: React.ReactNode;
  children: React.ReactNode;
}

export function Panel({ title, level = 2, titleSize = "sm", action, children }: PanelProps) {
  const Heading = level === 2 ? "h2" : "h3";

  return (
    <section className="rounded-lg border border-border bg-card p-4">
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
        <Heading
          className={cn(
            "text-foreground",
            titleSize === "sm" ? "text-sm font-medium" : "text-lg font-semibold tracking-tight",
          )}
        >
          {title}
        </Heading>
        {action}
      </div>
      <div className="mt-3">{children}</div>
    </section>
  );
}

/** An empty panel, or one whose read failed. One line either way. */
export function PanelNote({ children }: { children: React.ReactNode }) {
  return <p className="text-sm text-muted-foreground">{children}</p>;
}

/**
 * What a failed context read says.
 *
 * It names the panel and says the page is otherwise intact, because that is the
 * question a reader has: the rest of this screen loaded, so is what they are
 * looking at complete?
 */
export function PanelUnavailable({
  subject,
  isAlone = true,
}: {
  subject: string;
  /** False when something else on the page failed too. */
  isAlone?: boolean;
}) {
  return (
    <div className="flex flex-col items-start gap-3">
      <PanelNote>
        {subject} could not be loaded.{isAlone && " The rest of this page is up to date."}
      </PanelNote>
      <RefreshButton />
    </div>
  );
}

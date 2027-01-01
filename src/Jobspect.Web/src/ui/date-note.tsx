import type { DateNote as Note } from "@/lib/date-notes";
import { cn } from "@/lib/utils";

export interface DateNoteProps {
  note: Note;
  /** For the chip alone. */
  chipClassName?: string;
}

/**
 * A date with something to say about it: a chip while it can still be acted on, full
 * strength once it has gone and is still owed something, and ordinary text otherwise.
 * The words say which.
 */
export function DateNote({ note, chipClassName }: DateNoteProps) {
  const time = <time dateTime={note.date}>{note.label}</time>;

  if (note.pressing) {
    return (
      <span
        className={cn(
          // In light its fill is all but the colour of the page, so it has an edge as well.
          "inline-flex h-5 items-center rounded-4xl border border-border-strong bg-muted px-2 text-xs font-medium whitespace-nowrap text-foreground dark:border-transparent",
          chipClassName,
        )}
      >
        {time}
      </span>
    );
  }

  return note.owed === true ? <span className="font-medium text-foreground">{time}</span> : time;
}

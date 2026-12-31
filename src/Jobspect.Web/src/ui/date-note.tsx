import type { DateNote as Note } from "@/lib/date-notes";

/**
 * A date with something to say about it: a chip while it can still be acted on, and
 * ordinary text once it has gone or is a while off. The words say which.
 */
export function DateNote({ note }: { note: Note }) {
  const time = <time dateTime={note.date}>{note.label}</time>;

  return note.pressing ? (
    <span className="inline-flex h-5 items-center rounded-4xl bg-muted px-2 text-xs font-medium whitespace-nowrap text-foreground">
      {time}
    </span>
  ) : (
    time
  );
}

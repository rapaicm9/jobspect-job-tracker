/** A row of figures on a wide screen, and a list of them on a phone. */
export function Figures({ children }: { children: React.ReactNode }) {
  return <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-3">{children}</dl>;
}

/**
 * One named figure. An absent one is said in words, never as a zero, and keeps its
 * place so the reader can see it was asked for.
 */
export function Figure({
  name,
  value,
  note,
}: {
  name: string;
  value: string | null;
  note?: string;
}) {
  return (
    <div className="flex flex-col gap-0.5 max-sm:flex-row max-sm:items-baseline max-sm:justify-between max-sm:gap-4">
      <dt className="text-sm text-muted-foreground">{name}</dt>
      <dd className="max-sm:text-right">
        {value === null ? (
          <span className="text-sm text-muted-foreground">Not enough data</span>
        ) : (
          <span className="font-medium text-foreground tabular-nums">{value}</span>
        )}
        {note !== undefined && (
          <span className="block text-xs text-muted-foreground tabular-nums">{note}</span>
        )}
      </dd>
    </div>
  );
}

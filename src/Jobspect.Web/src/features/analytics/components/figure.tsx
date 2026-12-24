/**
 * One named figure. An absent one is said in words, never as a zero, and keeps
 * its place so the reader can see it was asked for.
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
    <div className="flex items-baseline justify-between gap-4">
      <dt className="text-sm text-muted-foreground">{name}</dt>
      <dd className="text-right">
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

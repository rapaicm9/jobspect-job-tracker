import { nameOf, type Scope } from "../scope";

/**
 * Which campaign a panel is about, in every panel that is about one. The control
 * that says so is in the header, and that is gone after one scroll.
 */
export function ScopeName({ scope }: { scope: Scope | null }) {
  if (scope === null) return null;

  return <p className="min-w-0 truncate text-sm text-muted-foreground">{nameOf(scope)}</p>;
}

/** The one campaign the screen is being read through. */
export interface Scope {
  id: string;
  /** Null when the campaigns could not be read, which is not a reason to hide it. */
  name: string | null;
}

export function nameOf({ name }: Scope): string {
  return name ?? "One campaign";
}

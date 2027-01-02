/** How many of a screen's reads failed, as far as what to say about it goes. */
export type Failures = "none" | "some" | "all";

/**
 * Waits for every read, so it is for a panel that has already failed: the others
 * should not be held back to find out.
 */
export async function countFailures(
  reads: (Promise<{ kind: string }> | { kind: string })[],
): Promise<Failures> {
  const settled = await Promise.all(reads);
  const failed = settled.filter(({ kind }) => kind === "failed").length;

  return failed === 0 ? "none" : failed === settled.length ? "all" : "some";
}

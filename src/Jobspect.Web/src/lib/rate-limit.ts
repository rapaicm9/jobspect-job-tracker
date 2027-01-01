/** "1 second" or "30 seconds", for how long the API asked to be left alone. */
export function seconds(count: number): string {
  return count === 1 ? "1 second" : `${String(count)} seconds`;
}

/**
 * What to say when the budget of requests is spent. Trying again at once is what keeps
 * it spent, so this says how long to wait whenever the API did.
 */
export function tooManyRequests(retryAfterSeconds: number | null): string {
  return retryAfterSeconds === null
    ? "Too many requests just now. Wait a moment and try again."
    : `Too many requests just now. Try again in ${seconds(retryAfterSeconds)}.`;
}

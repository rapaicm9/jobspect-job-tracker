/**
 * Current names the runtime's own list leaves out. It enumerates the older
 * spelling of each, and somebody in Kyiv should not have to search for "Kiev".
 */
const CURRENT_NAMES = [
  "Etc/UTC",
  "America/Argentina/Buenos_Aires",
  "America/Nuuk",
  "Asia/Ho_Chi_Minh",
  "Asia/Kathmandu",
  "Asia/Kolkata",
  "Asia/Yangon",
  "Europe/Kyiv",
];

/** Every zone worth offering, the account's own included whatever it is called. */
export function timeZoneOptions(current: string): string[] {
  return [...new Set([current, ...CURRENT_NAMES, ...Intl.supportedValuesOf("timeZone")])].sort(
    (a, b) => a.localeCompare(b, "en"),
  );
}

/**
 * "Friday 14:05" where that zone is, or null for a name this runtime does not
 * know - which a half-typed one is until it is finished.
 */
export function clockIn(timeZoneId: string, at: number): string | null {
  try {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: timeZoneId,
      weekday: "long",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(at);
    const read = (type: Intl.DateTimeFormatPartTypes) =>
      parts.find((part) => part.type === type)?.value ?? "";

    return `${read("weekday")} ${read("hour")}:${read("minute")}`;
  } catch {
    return null;
  }
}

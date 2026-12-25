/**
 * Current names for zones the runtime still lists under an older one. Both are
 * the same zone; only one of them is what anybody there calls the place.
 */
const CURRENT_NAMES: Record<string, string> = {
  "America/Buenos_Aires": "America/Argentina/Buenos_Aires",
  "America/Godthab": "America/Nuuk",
  "Asia/Calcutta": "Asia/Kolkata",
  "Asia/Katmandu": "Asia/Kathmandu",
  "Asia/Rangoon": "Asia/Yangon",
  "Asia/Saigon": "Asia/Ho_Chi_Minh",
  "Europe/Kiev": "Europe/Kyiv",
  UTC: "Etc/UTC",
};

export function currentName(timeZoneId: string): string {
  return CURRENT_NAMES[timeZoneId] ?? timeZoneId;
}

export interface Country {
  code: string;
  name: string;
  /** Usually one. Where there are several, somebody has to say which. */
  timeZoneIds: string[];
}

/** What an account starts on, so it has to be something the list can show. */
const NOWHERE: Country = {
  code: "UTC",
  name: "No country (UTC)",
  timeZoneIds: ["Etc/UTC"],
};

/** Codes with a name and a zone that are not a place somebody lives. */
const NOT_COUNTRIES = new Set(["EU", "EZ", "QO", "UN", "XA", "XB", "ZZ"]);

const LETTERS = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"];

/** Newer than the type library, and a getter before it was a method. */
type LocaleWithZones = Intl.Locale & {
  getTimeZones?: () => string[] | undefined;
  timeZones?: string[];
};

let countries: Country[] | undefined;

/**
 * Every country and the zones in it, from the runtime's own data.
 *
 * There is no list of regions to ask for, so every two-letter code is tried. For
 * the server, which has one runtime: a browser may know fewer.
 */
export function listCountries(): Country[] {
  if (countries !== undefined) return countries;

  const names = new Intl.DisplayNames("en", { type: "region", fallback: "none" });
  const found: Country[] = [];

  for (const code of LETTERS.flatMap((first) => LETTERS.map((second) => first + second))) {
    const name = names.of(code);
    const locale: LocaleWithZones = new Intl.Locale(`und-${code}`);
    // A retired code reads as the country that replaced it.
    if (name === undefined || locale.region !== code || NOT_COUNTRIES.has(code)) continue;

    const zones = locale.getTimeZones?.() ?? locale.timeZones ?? [];
    if (zones.length > 0) found.push({ code, name, timeZoneIds: zones.map(currentName) });
  }

  countries = [...found.sort((a, b) => a.name.localeCompare(b.name, "en")), NOWHERE];
  return countries;
}

/** The one country a zone belongs to, or null when it is none or several. */
export function countryOf(timeZoneId: string, all: readonly Country[]): Country | null {
  const holding = all.filter(({ timeZoneIds }) => timeZoneIds.includes(currentName(timeZoneId)));

  return holding.length === 1 ? (holding[0] ?? null) : null;
}

/** "New York", or "Knox, Indiana" for a zone named inside another. */
export function placeName(timeZoneId: string): string {
  const [area = "", ...places] = timeZoneId.split("/");

  return (places.length === 0 ? [area] : places.reverse()).join(", ").replaceAll("_", " ");
}

/**
 * "Friday 14:05" where that zone is, or null for a name this runtime does not
 * know.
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

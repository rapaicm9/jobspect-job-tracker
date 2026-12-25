import { describe, expect, it } from "vitest";

import { clockIn, countryOf, currentName, listCountries, placeName } from "@/lib/time-zones";

const countries = listCountries();
const zonesOf = (code: string) =>
  countries.find((country) => country.code === code)?.timeZoneIds ?? [];

describe("listCountries", () => {
  it("knows the one zone of a country whose people live elsewhere in it", () => {
    expect(zonesOf("RS")).toEqual(["Europe/Belgrade"]);
  });

  it("offers every zone where there are several", () => {
    expect(zonesOf("US")).toEqual(
      expect.arrayContaining(["America/New_York", "America/Los_Angeles", "Pacific/Honolulu"]),
    );
  });

  it("uses the names places go by now", () => {
    expect(zonesOf("IN")).toEqual(["Asia/Kolkata"]);
    expect(zonesOf("UA")).toContain("Europe/Kyiv");
  });

  it("lists each once, and nothing that is not a place", () => {
    const names = countries.map(({ name }) => name);

    expect(new Set(names).size).toBe(names.length);
    expect(names).not.toEqual(expect.arrayContaining(["European Union"]));
    expect(names).not.toEqual(expect.arrayContaining(["United Nations"]));
  });

  it("can show what a new account starts on", () => {
    expect(countryOf("Etc/UTC", countries)?.code).toBe("UTC");
  });
});

describe("countryOf", () => {
  it("finds the country from either name of a zone", () => {
    expect(countryOf("Europe/Kiev", countries)?.code).toBe("UA");
    expect(countryOf(currentName("Europe/Kiev"), countries)?.code).toBe("UA");
  });

  it("does not guess when there is none, or more than one", () => {
    const shared = [
      { code: "A", name: "A", timeZoneIds: ["X/Y"] },
      { code: "B", name: "B", timeZoneIds: ["X/Y"] },
    ];

    expect(countryOf("Etc/GMT-3", countries)).toBeNull();
    expect(countryOf("X/Y", shared)).toBeNull();
  });
});

describe("placeName", () => {
  it.each([
    ["America/New_York", "New York"],
    ["America/Indiana/Knox", "Knox, Indiana"],
    ["Etc/UTC", "UTC"],
  ])("reads %s as %s", (id, name) => {
    expect(placeName(id)).toBe(name);
  });
});

describe("clockIn", () => {
  const at = Date.UTC(2026, 11, 25, 23, 30);

  it("reads the day as well as the hour, because they can differ", () => {
    expect(clockIn("Etc/UTC", at)).toBe("Friday 23:30");
    expect(clockIn("Europe/Belgrade", at)).toBe("Saturday 00:30");
  });

  it("answers null for a name that is not a zone", () => {
    expect(clockIn("Europe/Belg", at)).toBeNull();
  });
});

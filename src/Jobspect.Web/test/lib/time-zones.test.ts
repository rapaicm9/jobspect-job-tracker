import { describe, expect, it } from "vitest";

import { clockIn, timeZoneOptions } from "@/lib/time-zones";

describe("timeZoneOptions", () => {
  it("offers current names beside the older ones the runtime lists", () => {
    expect(timeZoneOptions("Etc/UTC")).toEqual(
      expect.arrayContaining(["Europe/Kyiv", "Asia/Kolkata", "Europe/Belgrade"]),
    );
  });

  it("always offers the account's own, once", () => {
    const options = timeZoneOptions("Etc/GMT-3");

    expect(options.filter((zone) => zone === "Etc/GMT-3")).toHaveLength(1);
  });
});

describe("clockIn", () => {
  const at = Date.UTC(2026, 11, 25, 23, 30);

  it("reads the day as well as the hour, because they can differ", () => {
    expect(clockIn("Etc/UTC", at)).toBe("Friday 23:30");
    expect(clockIn("Europe/Belgrade", at)).toBe("Saturday 00:30");
  });

  it("answers null for a name that is not a zone yet", () => {
    expect(clockIn("Europe/Belg", at)).toBeNull();
    expect(clockIn("", at)).toBeNull();
  });
});

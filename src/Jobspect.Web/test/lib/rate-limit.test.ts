import { describe, expect, it } from "vitest";

import { seconds, tooManyRequests } from "@/lib/rate-limit";

describe("how long to wait", () => {
  it("counts one as one", () => {
    expect(seconds(1)).toBe("1 second");
    expect(seconds(30)).toBe("30 seconds");
    expect(seconds(0)).toBe("0 seconds");
  });

  it("names the wait when the API did, and asks for patience when it did not", () => {
    expect(tooManyRequests(1)).toBe("Too many requests just now. Try again in 1 second.");
    expect(tooManyRequests(null)).toBe("Too many requests just now. Wait a moment and try again.");
  });
});

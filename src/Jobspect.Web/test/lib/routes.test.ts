import { globSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { routeOf, ROUTES } from "@/lib/routes";

describe("ROUTES", () => {
  it("lists every page there is", () => {
    const pages = globSync("src/app/**/page.tsx").map((file) => {
      const path = file
        .replaceAll("\\", "/")
        .replace(/^src\/app/, "")
        .replace(/\/page\.tsx$/, "")
        .replace(/\/\([^)]+\)/g, "");
      return path === "" ? "/" : path;
    });

    expect([...ROUTES].sort()).toEqual(pages.sort());
  });
});

describe("routeOf", () => {
  it("answers with a pattern, and with nothing for an address it does not know", () => {
    expect(routeOf("/applications/0199aaaa")).toBe("/applications/[id]");
    expect(routeOf("/applications/new")).toBe("/applications/new");
    expect(routeOf("/jane-doe")).toBeNull();
  });
});

import { describe, expect, it } from "vitest";

import {
  CLOSE_SEVERAL_AS,
  MAX_SELECTED,
  nothingSelected,
  withEvery,
  withPressed,
  type Selection,
} from "@/features/applications/selection";
import { ACTIVE_STAGES } from "@/lib/enums";
import { legalMoves } from "@/features/applications/stage-moves";

const LISTED = ["a", "b", "c", "d", "e"];

const press = (
  selection: Selection,
  id: string,
  { isOn = true, isRange = false } = {},
  listed: readonly string[] = LISTED,
) => withPressed(selection, listed, { id, isOn, isRange });

const ids = (selection: Selection) => [...selection.ids];

describe("pressing a row", () => {
  it("picks it, and lets go of it again", () => {
    const one = press(nothingSelected(""), "b");
    expect(ids(one)).toEqual(["b"]);
    expect(ids(press(one, "b", { isOn: false }))).toEqual([]);
  });

  it("takes everything back to the last one with a range, in either direction", () => {
    expect(ids(press(press(nothingSelected(""), "b"), "d", { isRange: true }))).toEqual([
      "b",
      "c",
      "d",
    ]);
    expect(ids(press(press(nothingSelected(""), "d"), "b", { isRange: true })).sort()).toEqual([
      "b",
      "c",
      "d",
    ]);
  });

  it("lets go of a range as it picks one", () => {
    const every = press(withEvery(nothingSelected(""), LISTED), "b", { isOn: false });
    expect(ids(press(every, "d", { isOn: false, isRange: true }))).toEqual(["a", "e"]);
  });

  it("is that row alone when there is no other end to a range", () => {
    expect(ids(press(nothingSelected(""), "c", { isRange: true }))).toEqual(["c"]);

    const gone = press(nothingSelected(""), "a");
    expect(ids(press(gone, "d", { isRange: true }, ["b", "c", "d"]))).toEqual(["d"]);
  });

  it("forgets one that is no longer listed", () => {
    const picked = press(press(nothingSelected(""), "a"), "b");
    expect(ids(press(picked, "c", {}, ["b", "c"]))).toEqual(["b", "c"]);
  });
});

describe("as many as one request can move", () => {
  const many = Array.from({ length: MAX_SELECTED + 5 }, (_, index) => `row-${String(index)}`);

  it("is where picking every one of them stops", () => {
    expect(withEvery(nothingSelected(""), many).ids.size).toBe(MAX_SELECTED);
  });

  it("is where pressing stops too, until one is let go of", () => {
    const full = withEvery(nothingSelected(""), many);
    expect(press(full, "row-104", {}, many).ids.has("row-104")).toBe(false);

    const room = press(full, "row-0", { isOn: false }, many);
    expect(press(room, "row-104", {}, many).ids.has("row-104")).toBe(true);
  });
});

it("offers only what every open stage can be closed as", () => {
  for (const stage of ACTIVE_STAGES) {
    expect(legalMoves(stage).closeAs).toEqual(expect.arrayContaining([...CLOSE_SEVERAL_AS]));
  }
});

// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  leaveApplication,
  rememberList,
  rememberOpened,
  searchLeft,
  takeReturning,
} from "@/features/applications/way-back";

const MINE = "account-1";
const ASKED = "lane=Interview&query=figma&campaignId=c1";

beforeEach(() => {
  sessionStorage.clear();
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("what the list was asked for", () => {
  it("is kept without its campaign, which the header may have changed since", () => {
    rememberList(MINE, ASKED);

    expect(searchLeft(MINE)).toBe("lane=Interview&query=figma");
  });

  it("is not told to the next account to use the tab", () => {
    rememberList(MINE, ASKED);

    expect(searchLeft("account-2")).toBe("");
  });

  it("is nothing where there is no storage, or there is junk in it", () => {
    expect(searchLeft(MINE)).toBe("");
    sessionStorage.setItem("jobspect.list", "{");
    expect(searchLeft(MINE)).toBe("");

    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("denied");
    });
    expect(() => {
      rememberList(MINE, ASKED);
    }).not.toThrow();
  });
});

describe("coming back from a row", () => {
  function openAndLeave(id = "a1") {
    rememberList(MINE, ASKED);
    rememberOpened(MINE, ASKED, "a1", 3);
    leaveApplication(id);
  }

  it("says which, and how much of the list was there, and only once", () => {
    openAndLeave();

    expect(takeReturning(MINE, ASKED)).toEqual({ id: "a1", pages: 3 });
    expect(takeReturning(MINE, ASKED)).toBeNull();
  });

  it("is not what a visit to another list is, or from another application", () => {
    openAndLeave();
    expect(takeReturning(MINE, "lane=Offer")).toBeNull();

    openAndLeave("a2");
    expect(takeReturning(MINE, ASKED)).toBeNull();
  });

  it("is not what a visit some time later is", () => {
    openAndLeave();
    vi.advanceTimersByTime(20_000);

    expect(takeReturning(MINE, ASKED)).toBeNull();
  });

  it("goes by what was asked as the row was opened, which the list may not show yet", () => {
    rememberList(MINE, "lane=Interview");
    rememberOpened(MINE, ASKED, "a1", 1);
    leaveApplication("a1");

    expect(searchLeft(MINE)).toBe("lane=Interview&query=figma");
    expect(takeReturning(MINE, ASKED)).toEqual({ id: "a1", pages: 1 });
  });

  it("is forgotten once the list is asked for something else", () => {
    openAndLeave();
    rememberList(MINE, "lane=Offer");
    rememberList(MINE, ASKED);

    expect(takeReturning(MINE, ASKED)).toBeNull();
  });
});

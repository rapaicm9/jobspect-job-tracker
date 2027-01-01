/**
 * The list as it was last left, for the way back to it from an application.
 *
 * Kept by the tab and not in the address of the application: a link to one is about that
 * application, and whoever opens it has no list to go back to. Kept by account as well,
 * because a tab outlives a session and what was searched for is the last one's own.
 */

const KEY = "jobspect.list";

interface LeftList {
  account: string;
  /** What was asked of the list, as an address would have it. */
  search: string;
  /** The row that was opened, and how many pages were on the screen with it. */
  opened: { id: string; pages: number } | null;
}

function read(account: string): LeftList | null {
  try {
    const left = JSON.parse(sessionStorage.getItem(KEY) ?? "null") as LeftList | null;
    return left?.account === account ? left : null;
  } catch {
    // Storage that is turned off, or that somebody has written in.
    return null;
  }
}

function write(left: LeftList): void {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(left));
  } catch {
    // The way back then leads to the whole list, as it would in a new tab.
  }
}

/** Remembers what the list is being asked for, for as long as the tab is open. */
export function rememberList(account: string, search: string): void {
  const left = read(account);

  write({ account, search, opened: left?.search === search ? left.opened : null });
}

/**
 * Remembers which row the list was left by, with what was asked of it at that moment. A
 * row can be opened while the last search is still on its way.
 */
export function rememberOpened(account: string, search: string, id: string, pages: number): void {
  write({ account, search, opened: { id, pages } });
}

/** What the list was asked for, without the campaign, which the header may have changed. */
export function searchLeft(account: string): string {
  const params = new URLSearchParams(read(account)?.search);
  params.delete("campaignId");

  return params.toString();
}

/** When an application was left, and which. Gone with the page, like the visit itself. */
let leaving: { id: string; at: number } | null = null;

/** As long as a slow list may take to arrive, and no longer than one visit takes. */
const STILL_RETURNING_MS = 15_000;

export function leaveApplication(id: string): void {
  leaving = { id, at: Date.now() };
}

/**
 * The row the reader is coming back from, when that is what this is: the same list, just
 * after that application. Answers once, so that a later visit opens at the top.
 */
export function takeReturning(account: string, search: string): LeftList["opened"] {
  const from = leaving;
  leaving = null;

  const left = read(account);
  const opened = left?.search === search ? left.opened : null;
  if (from === null || opened === null || from.id !== opened.id) return null;

  return Date.now() - from.at < STILL_RETURNING_MS ? opened : null;
}

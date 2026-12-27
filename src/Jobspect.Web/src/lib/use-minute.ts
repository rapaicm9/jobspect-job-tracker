import { useSyncExternalStore } from "react";

const MINUTE = 60_000;

function onEachSecond(notify: () => void): () => void {
  const timer = setInterval(notify, 1_000);
  return () => {
    clearInterval(timer);
  };
}

/** Rounded, so a tick inside the same minute is not a change. */
function thisMinute(): number {
  return Math.floor(Date.now() / MINUTE) * MINUTE;
}

/** The current minute, or null on the server, which has not the reader's clock. */
export function useMinute(): number | null {
  return useSyncExternalStore<number | null>(onEachSecond, thisMinute, () => null);
}

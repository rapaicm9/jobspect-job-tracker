import { useSyncExternalStore } from "react";

import { currentName } from "./time-zones";

function neverChanges(): () => void {
  return () => undefined;
}

function deviceZone(): string {
  const { timeZone } = Intl.DateTimeFormat().resolvedOptions();

  // What Chrome reports when it cannot tell. It formats times as UTC then, and
  // the API knows no zone by this name.
  return timeZone === "Etc/Unknown" ? "Etc/UTC" : currentName(timeZone);
}

/** The zone this device is set to, or null on the server, which cannot know. */
export function useDeviceZone(): string | null {
  return useSyncExternalStore<string | null>(neverChanges, deviceZone, () => null);
}

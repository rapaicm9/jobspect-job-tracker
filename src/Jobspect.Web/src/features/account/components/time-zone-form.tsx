"use client";

// Client-owned for the clock, for the device's own zone, which only the browser
// knows, and because the second list depends on the first.

import { useState, useSyncExternalStore, useTransition } from "react";

import { clockIn, countryOf, currentName, placeName, type Country } from "@/lib/time-zones";
import { Button } from "@/ui/button";
import { FieldShell } from "@/ui/fields/field-shell";
import { FormActions, FormError } from "@/ui/fields/form-actions";
import { NativeSelect } from "@/ui/native-select";

import { updateTimeZone } from "../actions/update-time-zone";

const MINUTE = 60_000;

function onEachMinute(notify: () => void): () => void {
  const timer = setInterval(notify, 1_000);
  return () => {
    clearInterval(timer);
  };
}

/** Rounded, so a tick inside the same minute is not a change. */
function thisMinute(): number {
  return Math.floor(Date.now() / MINUTE) * MINUTE;
}

function neverChanges(): () => void {
  return () => undefined;
}

function deviceZone(): string {
  return currentName(Intl.DateTimeFormat().resolvedOptions().timeZone);
}

export interface TimeZoneFormProps {
  timeZoneId: string;
  /** From the server: a browser may not hold the data they come from. */
  countries: readonly Country[];
}

/**
 * Asks for the country rather than the zone. Most have one zone, and nobody
 * outside its namesake city should have to know which city that is.
 */
export function TimeZoneForm({ timeZoneId, countries }: TimeZoneFormProps) {
  const stored = currentName(timeZoneId);

  // Null on the server, which has neither the reader's clock nor their zone.
  const now = useSyncExternalStore<number | null>(onEachMinute, thisMinute, () => null);
  const device = useSyncExternalStore<string | null>(neverChanges, deviceZone, () => null);

  const [code, setCode] = useState(() => countryOf(stored, countries)?.code ?? "");
  /** Null while a country with several zones is waiting for one of them. */
  const [zone, setZone] = useState<string | null>(stored);
  const [missing, setMissing] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [isSaving, startSaving] = useTransition();

  const country = countries.find((candidate) => candidate.code === code);
  const several = country !== undefined && country.timeZoneIds.length > 1;
  const clock = now === null || zone === null ? null : clockIn(zone, now);

  const choose = (next: string | null) => {
    setZone(next);
    setMissing(false);
    setProblem(null);
    setSaved(false);
  };

  const chooseCountry = (next: string) => {
    const zones = countries.find((candidate) => candidate.code === next)?.timeZoneIds ?? [];
    setCode(next);
    choose(zones.length === 1 ? (zones[0] ?? null) : null);
  };

  const save = (chosen: string | null) => {
    if (chosen === null) {
      setMissing(true);
      return;
    }

    startSaving(async () => {
      const result = await updateTimeZone({ timeZoneId: chosen });

      if (result.kind === "saved") {
        setSaved(true);
      } else {
        setProblem(
          result.kind === "invalid"
            ? Object.values(result.fieldErrors).flat().join(" ")
            : "The timezone was not changed. Try again in a moment.",
        );
      }
    });
  };

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        save(zone);
      }}
      className="flex max-w-md flex-col gap-4"
      noValidate
    >
      {device !== null && device !== stored && (
        <Button
          type="button"
          variant="outline"
          disabled={isSaving}
          className="h-auto min-h-8 max-w-full self-start py-1 text-left whitespace-normal"
          onClick={() => {
            setCode(countryOf(device, countries)?.code ?? "");
            choose(device);
            save(device);
          }}
        >
          Use this device&apos;s timezone, {placeName(device)}
        </Button>
      )}

      <FieldShell
        label="Country"
        description="Sets your timezone, which decides when every reminder reaches you."
        messages={[]}
      >
        {(binding) => (
          <NativeSelect
            {...binding}
            className="w-full max-w-none border-input"
            value={code}
            onChange={(event) => {
              chooseCountry(event.target.value);
            }}
          >
            {code === "" && (
              <option value="" disabled>
                Choose a country
              </option>
            )}
            {countries.map((candidate) => (
              <option key={candidate.code} value={candidate.code}>
                {candidate.name}
              </option>
            ))}
          </NativeSelect>
        )}
      </FieldShell>

      {several && (
        <FieldShell
          label="Timezone"
          description={`${country.name} has more than one. Choose the place that shares your time.`}
          messages={missing ? ["Choose a timezone."] : []}
        >
          {(binding) => (
            <NativeSelect
              {...binding}
              className="w-full max-w-none border-input"
              value={zone ?? ""}
              onChange={(event) => {
                choose(event.target.value);
              }}
            >
              <option value="" disabled>
                Choose a timezone
              </option>
              {country.timeZoneIds.map((id) => {
                const time = now === null ? null : clockIn(id, now);

                return (
                  <option key={id} value={id}>
                    {time === null ? placeName(id) : `${placeName(id)}, ${time}`}
                  </option>
                );
              })}
            </NativeSelect>
          )}
        </FieldShell>
      )}

      {zone !== null && (
        <p className="text-sm text-muted-foreground">
          {placeName(zone)} time{clock !== null && `. It is ${clock} there now.`}
        </p>
      )}

      <p className="text-sm text-muted-foreground">
        Reminders already scheduled keep the time they were given. A change applies to the ones set
        after it.
      </p>

      <FormError message={problem} />
      <FormActions submitLabel="Save timezone" pendingLabel="Saving…" pending={isSaving} />
      <p role="status" className="text-sm text-muted-foreground empty:hidden">
        {saved ? "Timezone saved." : ""}
      </p>
    </form>
  );
}

"use client";

// Client-owned for the clock and for the device's own zone, which only the
// browser knows.

import { useState, useTransition } from "react";

import { clockIn, currentName, placeName, type Country } from "@/lib/time-zones";
import { useDeviceZone } from "@/lib/use-device-zone";
import { useMinute } from "@/lib/use-minute";
import { Button } from "@/ui/button";
import { FormActions, FormError } from "@/ui/fields/form-actions";
import { TimeZonePicker } from "@/ui/fields/time-zone-picker";

import { updateTimeZone } from "../actions/update-time-zone";

export interface TimeZoneFormProps {
  timeZoneId: string;
  /** From the server: a browser may not hold the data they come from. */
  countries: readonly Country[];
}

export function TimeZoneForm({ timeZoneId, countries }: TimeZoneFormProps) {
  const stored = currentName(timeZoneId);

  const now = useMinute();
  const device = useDeviceZone();

  /** Null while a country with several zones is waiting for one of them. */
  const [zone, setZone] = useState<string | null>(stored);
  const [missing, setMissing] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [isSaving, startSaving] = useTransition();

  const clock = now === null || zone === null ? null : clockIn(zone, now);

  const choose = (next: string | null) => {
    setZone(next);
    setMissing(false);
    setProblem(null);
    setSaved(false);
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
          className="h-auto max-w-full self-start py-1 text-left whitespace-normal"
          onClick={() => {
            choose(device);
            save(device);
          }}
        >
          Use this device&apos;s timezone, {placeName(device)}
        </Button>
      )}

      <TimeZonePicker
        zone={zone}
        onChange={choose}
        countries={countries}
        description="Sets your timezone, which decides when every reminder reaches you."
        messages={missing ? ["Choose a timezone."] : []}
      />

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

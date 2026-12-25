"use client";

// Client-owned for the clock, which has to follow what is being typed, and for
// the device's own zone, which only the browser knows.

import { standardSchemaResolver } from "@hookform/resolvers/standard-schema";
import { useState, useSyncExternalStore, useTransition } from "react";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";

import { requiredText } from "@/lib/form-schema";
import { clockIn } from "@/lib/time-zones";
import { Button } from "@/ui/button";
import { FormActions, FormError } from "@/ui/fields/form-actions";
import { applyFieldErrors } from "@/ui/fields/server-errors";
import { TextField } from "@/ui/fields/text-field";

import { updateTimeZone } from "../actions/update-time-zone";

const schema = z.object({ timeZoneId: requiredText("A timezone is required.") });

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
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

export interface TimeZoneFormProps {
  timeZoneId: string;
  options: readonly string[];
}

export function TimeZoneForm({ timeZoneId, options }: TimeZoneFormProps) {
  // Null on the server, which has neither the reader's clock nor their zone.
  const now = useSyncExternalStore<number | null>(onEachMinute, thisMinute, () => null);
  const device = useSyncExternalStore<string | null>(neverChanges, deviceZone, () => null);

  const [problem, setProblem] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [isSaving, startSaving] = useTransition();

  const form = useForm<z.input<typeof schema>, unknown, z.output<typeof schema>>({
    resolver: standardSchemaResolver(schema),
    criteriaMode: "all",
    defaultValues: { timeZoneId },
  });

  const typed = useWatch({ control: form.control, name: "timeZoneId" });
  const clock = now === null ? null : clockIn(typed.trim(), now);

  const save = (values: z.output<typeof schema>) => {
    setProblem(null);
    setSaved(false);

    startSaving(async () => {
      const result = await updateTimeZone(values);

      switch (result.kind) {
        case "saved":
          setSaved(true);
          return;

        case "invalid": {
          const unplaced = applyFieldErrors(form.setError, result.fieldErrors, ["timeZoneId"]);
          if (unplaced.length > 0) setProblem(unplaced.join(" "));
          return;
        }

        case "failed":
          setProblem("The timezone was not changed. Try again in a moment.");
      }
    });
  };

  return (
    <form
      onSubmit={(event) => void form.handleSubmit(save)(event)}
      className="flex max-w-md flex-col gap-4"
      noValidate
    >
      <TextField
        control={form.control}
        name="timeZoneId"
        label="Timezone"
        suggestions={options}
        autoComplete="off"
        description="Decides when every reminder reaches you. Start typing a city to find yours."
      />

      <p className="text-sm text-muted-foreground">
        {clock === null ? "Choose a timezone from the list." : `It is ${clock} there now.`}
      </p>

      {device !== null && device !== typed.trim() && (
        <div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-auto min-h-7 max-w-full py-1 whitespace-normal"
            onClick={() => {
              form.setValue("timeZoneId", device, { shouldDirty: true, shouldValidate: true });
            }}
          >
            Use this device&apos;s timezone, {device}
          </Button>
        </div>
      )}

      <p className="text-sm text-muted-foreground">
        Reminders already scheduled keep the time they were given. A change applies to the ones set
        after it.
      </p>

      <FormError message={problem} />
      <FormActions submitLabel="Save timezone" pendingLabel="Saving…" pending={isSaving} />
      <p role="status" className="text-sm text-muted-foreground empty:hidden">
        {saved && typed.trim() === timeZoneId ? "Timezone saved." : ""}
      </p>
    </form>
  );
}

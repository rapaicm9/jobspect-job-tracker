"use client";

import { standardSchemaResolver } from "@hookform/resolvers/standard-schema";
import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";

import { UpgradePrompt } from "@/features/billing";
import { Button } from "@/ui/button";
import { ConfirmDialog } from "@/ui/confirm-dialog";
import { FormActions, FormError } from "@/ui/fields/form-actions";
import { applyFieldErrors } from "@/ui/fields/server-errors";
import { TextField } from "@/ui/fields/text-field";

import { clearFollowUpRule, setFollowUpRule } from "../actions/follow-up-rule";

const WHOLE = "Enter a whole number of days.";

// Shape only. The range is the API's.
const schema = z.object({
  daysAfterApplied: z
    .string()
    .trim()
    .min(1, "A number of days is required.")
    .pipe(z.coerce.number<string>(WHOLE).int(WHOLE)),
});

/** The API's own usual choice, which it asks the form to offer. */
const USUAL_DAYS = 7;

export function FollowUpForm({ days }: { days: number | null }) {
  const [problem, setProblem] = useState<string | null>(null);
  const [locked, setLocked] = useState(false);
  const [saved, setSaved] = useState(false);
  const [isSaving, startSaving] = useTransition();

  const form = useForm<z.input<typeof schema>, unknown, z.output<typeof schema>>({
    resolver: standardSchemaResolver(schema),
    criteriaMode: "all",
    defaultValues: { daysAfterApplied: String(days ?? USUAL_DAYS) },
  });

  const save = (values: z.output<typeof schema>) => {
    setProblem(null);
    setLocked(false);
    setSaved(false);

    startSaving(async () => {
      const result = await setFollowUpRule({ days: values.daysAfterApplied });

      switch (result.kind) {
        case "saved":
          setSaved(true);
          return;

        case "invalid": {
          const unplaced = applyFieldErrors(form.setError, result.fieldErrors, [
            "daysAfterApplied",
          ]);
          if (unplaced.length > 0) setProblem(unplaced.join(" "));
          return;
        }

        case "locked":
          setLocked(true);
          return;

        case "unavailable":
          setProblem(result.message);
          return;

        default:
          setProblem("That was not saved. Try again in a moment.");
      }
    });
  };

  return (
    <form
      onSubmit={(event) => void form.handleSubmit(save)(event)}
      className="flex max-w-xs flex-col gap-4"
      noValidate
    >
      <TextField
        control={form.control}
        name="daysAfterApplied"
        label="Days without a reply"
        inputMode="numeric"
      />
      <FormError message={problem} />
      {locked && (
        <div role="alert">
          <UpgradePrompt entitlement="FollowUpRules" />
        </div>
      )}
      <FormActions
        submitLabel={days === null ? "Turn on follow-ups" : "Save days"}
        pendingLabel="Saving…"
        pending={isSaving}
      />
      <p role="status" className="text-sm text-muted-foreground empty:hidden">
        {saved ? "Saved." : ""}
      </p>
    </form>
  );
}

export function TurnOffFollowUps() {
  return (
    <ConfirmDialog
      trigger={
        <Button type="button" variant="outline" size="sm">
          Turn off
        </Button>
      }
      title="Turn off automatic follow-ups?"
      description="Follow-ups not yet sent are cancelled. The ones already in Reminders stay."
      confirmLabel="Turn off"
      pendingLabel="Turning off…"
      onConfirm={async () => {
        const result = await clearFollowUpRule();
        return result.kind === "cleared"
          ? null
          : "Follow-ups were not turned off. Try again in a moment.";
      }}
    />
  );
}

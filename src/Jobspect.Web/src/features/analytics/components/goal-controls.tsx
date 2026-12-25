"use client";

// Client-owned because the form is open or it is not, and because what somebody
// typed has to survive a refusal.

import { standardSchemaResolver } from "@hookform/resolvers/standard-schema";
import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";

import { UpgradePrompt } from "@/features/billing";
import { Button } from "@/ui/button";
import { FormActions, FormError } from "@/ui/fields/form-actions";
import { applyFieldErrors } from "@/ui/fields/server-errors";
import { TextField } from "@/ui/fields/text-field";

import { clearWeeklyGoal, setWeeklyGoal } from "../actions/weekly-goal";

const WHOLE = "Enter a whole number.";

// Shape only. The range is the API's, and it says what to do instead of zero.
const schema = z.object({
  target: z
    .string()
    .trim()
    .min(1, "A weekly target is required.")
    .pipe(z.coerce.number<string>(WHOLE).int(WHOLE)),
});

export interface GoalControlsProps {
  /** Null when there is no goal yet. */
  target: number | null;
  /** Setting one is paid. Clearing one never is. */
  canSet: boolean;
}

export function GoalControls({ target, canSet }: GoalControlsProps) {
  const [editing, setEditing] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [isClearing, startClearing] = useTransition();

  const clear = () => {
    setProblem(null);
    startClearing(async () => {
      const result = await clearWeeklyGoal();
      if (result.kind === "failed") setProblem("The goal was not cleared. Try again.");
    });
  };

  if (editing) {
    return (
      <GoalForm
        target={target}
        onDone={() => {
          setEditing(false);
        }}
      />
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        {canSet && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => {
              setProblem(null);
              setEditing(true);
            }}
          >
            {target === null ? "Set a goal" : "Change goal"}
          </Button>
        )}
        {target !== null && (
          <Button type="button" size="sm" variant="ghost" disabled={isClearing} onClick={clear}>
            {isClearing ? "Clearing…" : "Clear goal"}
          </Button>
        )}
      </div>
      <FormError message={problem} />
    </div>
  );
}

function GoalForm({ target, onDone }: { target: number | null; onDone: () => void }) {
  const [problem, setProblem] = useState<string | null>(null);
  const [locked, setLocked] = useState(false);
  const [isSaving, startSaving] = useTransition();

  const form = useForm<z.input<typeof schema>, unknown, z.output<typeof schema>>({
    resolver: standardSchemaResolver(schema),
    criteriaMode: "all",
    defaultValues: { target: target === null ? "" : String(target) },
  });

  const save = (values: z.output<typeof schema>) => {
    setProblem(null);
    setLocked(false);

    startSaving(async () => {
      const result = await setWeeklyGoal(values);

      switch (result.kind) {
        case "saved":
          onDone();
          return;

        case "invalid": {
          const unplaced = applyFieldErrors(form.setError, result.fieldErrors, ["target"]);
          if (unplaced.length > 0) setProblem(unplaced.join(" "));
          return;
        }

        case "locked":
          setLocked(true);
          return;

        case "failed":
          setProblem("That goal was not saved. Try again.");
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
        name="target"
        label="Applications a week"
        inputMode="numeric"
      />
      <FormError message={problem} />
      {locked && (
        <div role="alert">
          <UpgradePrompt entitlement="FullAnalytics">
            Setting a goal is part of Pro, so this was not saved.
          </UpgradePrompt>
        </div>
      )}
      <FormActions
        submitLabel="Save goal"
        pendingLabel="Saving…"
        pending={isSaving}
        onCancel={onDone}
      />
    </form>
  );
}

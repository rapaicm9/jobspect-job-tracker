"use client";

// Client-owned because the form is open or it is not, and because what somebody
// typed has to survive a refusal.

import { standardSchemaResolver } from "@hookform/resolvers/standard-schema";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";

import { UpgradePrompt } from "@/features/billing";
import { handFocusOn } from "@/lib/hand-focus-on";
import { Button } from "@/ui/button";
import { ConfirmDialog } from "@/ui/confirm-dialog";
import { FormActions, FormError } from "@/ui/fields/form-actions";
import { applyFieldErrors } from "@/ui/fields/server-errors";
import { TextField } from "@/ui/fields/text-field";
import { MoveMessage, type Message } from "@/ui/move-message";

import { clearWeeklyGoal, setWeeklyGoal } from "../actions/weekly-goal";

const WHOLE = "Enter a whole number.";
const NOT_CLEARED = "The goal was not cleared. Try again.";

// Shape only. The range is the API's to hold, and the field says what it is.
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

/** Where a keyboard goes when everything it was working on has left the page. */
function pageHeading(): HTMLElement | null {
  const heading = document.querySelector<HTMLElement>("main h1");
  if (heading !== null) heading.tabIndex = -1;

  return heading;
}

export function GoalControls({ target, canSet }: GoalControlsProps) {
  const [editing, setEditing] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [said, setSaid] = useState("");
  const [message, setMessage] = useState<Message | null>(null);
  const [isClearing, startClearing] = useTransition();
  const [isRestoring, startRestoring] = useTransition();
  const opener = useRef<HTMLButtonElement>(null);

  const dismiss = useCallback(() => {
    setMessage(null);
  }, []);

  const restore = (cleared: number) => {
    startRestoring(async () => {
      const result = await setWeeklyGoal({ target: cleared });
      if (result.kind === "saved") {
        setMessage(null);
        setSaid(`Goal set again: ${String(cleared)} a week.`);
        return;
      }

      setMessage({
        kind: "refused",
        text: "The goal was not set again.",
        action: {
          kind: "retry",
          run: () => {
            restore(cleared);
          },
        },
        answering: false,
      });
    });
  };

  const clear = () => {
    setProblem(null);
    setSaid("");
    startClearing(async () => {
      const result = await clearWeeklyGoal();
      if (result.kind === "failed") {
        setProblem(NOT_CLEARED);
        return;
      }

      if (target === null) return;
      setMessage({
        kind: "done",
        text: "Weekly goal cleared.",
        action: {
          kind: "undo",
          run: () => {
            restore(target);
          },
        },
        answering: false,
      });
    });
  };

  const open = () => {
    setProblem(null);
    setSaid("");
    setMessage(null);
    setEditing(true);
  };

  return (
    <div className="flex flex-col gap-3">
      {/* Always here, because a live region that arrives with its words in it is one
          nobody was listening to. */}
      <p role="status" className="sr-only">
        {said}
      </p>

      {editing ? (
        // Keyed, so that it is taken away and not turned into the row of buttons. Only
        // something that goes can hand its focus on.
        <div key="form" ref={handFocusOn(() => opener.current)}>
          <GoalForm
            target={target}
            onRefused={setSaid}
            onSaved={(saved) => {
              setSaid(`Goal saved: ${String(saved)} a week.`);
              setEditing(false);
            }}
            onCancel={() => {
              setSaid("");
              setEditing(false);
            }}
          />
        </div>
      ) : (
        <div key="buttons" className="flex flex-wrap items-center gap-2">
          {canSet && (
            <Button ref={opener} type="button" size="sm" variant="outline" onClick={open}>
              {target === null ? "Set a goal" : "Change goal"}
            </Button>
          )}
          {target !== null && canSet && (
            <Button
              ref={handFocusOn(() => opener.current)}
              type="button"
              size="sm"
              variant="ghost"
              disabled={isClearing}
              focusableWhenDisabled
              onClick={clear}
            >
              {isClearing ? "Clearing…" : "Clear goal"}
            </Button>
          )}
          {target !== null && !canSet && <ClearForGood />}
        </div>
      )}
      <FormError message={problem} />

      <MoveMessage
        message={message === null ? null : { ...message, answering: isRestoring }}
        onDismiss={dismiss}
        returnFocus={() => opener.current}
      />
    </div>
  );
}

/**
 * Asks first, where setting one again is paid. An undo that would be refused is a
 * worse answer than a question.
 */
function ClearForGood() {
  // It takes the whole panel with it, this button and the question included.
  useEffect(
    () => () => {
      queueMicrotask(() => {
        if (document.activeElement === document.body) pageHeading()?.focus();
      });
    },
    [],
  );

  return (
    <ConfirmDialog
      trigger={
        <Button type="button" size="sm" variant="ghost">
          Clear goal
        </Button>
      }
      title="Clear your weekly goal?"
      description="Setting one again is part of Pro. Your applications are not affected."
      confirmLabel="Clear goal"
      pendingLabel="Clearing…"
      onConfirm={async () => {
        const result = await clearWeeklyGoal();
        return result.kind === "failed" ? NOT_CLEARED : null;
      }}
    />
  );
}

interface GoalFormProps {
  target: number | null;
  onSaved: (target: number) => void;
  /** What the API said about the number, for whoever cannot see it appear. */
  onRefused: (reason: string) => void;
  onCancel: () => void;
}

function GoalForm({ target, onSaved, onRefused, onCancel }: GoalFormProps) {
  const [problem, setProblem] = useState<string | null>(null);
  const [locked, setLocked] = useState(false);
  const [isSaving, startSaving] = useTransition();

  const form = useForm<z.input<typeof schema>, unknown, z.output<typeof schema>>({
    resolver: standardSchemaResolver(schema),
    criteriaMode: "all",
    defaultValues: { target: target === null ? "" : String(target) },
  });

  const { setFocus } = form;
  useEffect(() => {
    setFocus("target", { shouldSelect: true });
  }, [setFocus]);

  const save = (values: z.output<typeof schema>) => {
    setProblem(null);
    setLocked(false);
    onRefused("");

    startSaving(async () => {
      const result = await setWeeklyGoal(values);

      switch (result.kind) {
        case "saved":
          onSaved(values.target);
          return;

        case "invalid": {
          const unplaced = applyFieldErrors(form.setError, result.fieldErrors, ["target"]);
          if (unplaced.length > 0) setProblem(unplaced.join(" "));
          onRefused((result.fieldErrors.target ?? []).join(" "));
          setFocus("target");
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
      onKeyDown={(event) => {
        if (event.key === "Escape" && !isSaving) onCancel();
      }}
      className="flex max-w-xs flex-col gap-4"
      noValidate
    >
      <TextField
        control={form.control}
        name="target"
        label="Applications a week"
        description="From 1 to 100."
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
        onCancel={onCancel}
      />
    </form>
  );
}

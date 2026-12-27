"use client";

// A Client Component because `useActionState` is a client hook: the field errors
// have to survive the round trip and re-render in place. The pages that mount it
// stay Server Components.
//
// It is not a react-hook-form form and does not need to be. The browser can post
// it on its own, it has no client-side rules worth stating, and the server owns
// every message - so what it takes from the forms kit is the wiring, not the
// library.

import { startTransition, useActionState, useEffect, useRef } from "react";

import type { Country } from "@/lib/time-zones";
import { Button } from "@/ui/button";
import { FieldShell } from "@/ui/fields/field-shell";
import { FormError } from "@/ui/fields/form-actions";
import { Input } from "@/ui/input";
import { PasswordInput } from "@/ui/password-input";

import { EMPTY_FORM_STATE, type AuthFormState } from "../form-state";

import { AccountTimeZone } from "./account-time-zone";

export interface CredentialFormProps {
  action: (state: AuthFormState, formData: FormData) => Promise<AuthFormState>;
  submitLabel: string;
  pendingLabel: string;
  /** "current-password" when signing in, "new-password" when registering. */
  passwordAutoComplete: "current-password" | "new-password";
  passwordHint?: string;
  /** Given when registering, which is when an account needs a timezone. */
  countries?: readonly Country[];
}

export function CredentialForm({
  action,
  submitLabel,
  pendingLabel,
  passwordAutoComplete,
  passwordHint,
  countries,
}: CredentialFormProps) {
  const [state, submit, pending] = useActionState(action, EMPTY_FORM_STATE);
  const form = useRef<HTMLFormElement>(null);

  // To the first thing that needs fixing. A form refused as a whole has no such
  // field, and leaves the reader on the button they pressed.
  useEffect(() => {
    form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [state]);

  return (
    <form
      ref={form}
      // For a submit that arrives before the page is running, or without scripts.
      action={submit}
      // Run by hand the rest of the time, because React empties a form whose
      // `action` it ran - and a refusal is when somebody needs what they typed.
      onSubmit={(event) => {
        event.preventDefault();
        if (pending) return;

        const formData = new FormData(event.currentTarget);
        startTransition(() => {
          submit(formData);
        });
      }}
      className="space-y-5"
      noValidate
    >
      <FormError message={state.formError} />

      <FieldShell label="Email" messages={state.fieldErrors.email ?? []}>
        {(binding) => (
          <Input {...binding} name="email" type="email" autoComplete="email" required />
        )}
      </FieldShell>

      <FieldShell
        label="Password"
        description={passwordHint}
        messages={state.fieldErrors.password ?? []}
      >
        {(binding) => (
          <PasswordInput
            {...binding}
            name="password"
            autoComplete={passwordAutoComplete}
            required
          />
        )}
      </FieldShell>

      {countries !== undefined && (
        <AccountTimeZone countries={countries} messages={state.fieldErrors.timeZoneId ?? []} />
      )}

      {/* Not `disabled`, which would drop the focus of whoever just pressed it. */}
      <Button type="submit" aria-disabled={pending} className="w-full aria-disabled:opacity-50">
        {pending ? pendingLabel : submitLabel}
      </Button>
    </form>
  );
}

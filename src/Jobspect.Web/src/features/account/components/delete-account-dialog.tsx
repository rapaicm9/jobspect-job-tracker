"use client";

import { useState, useTransition } from "react";

import { Button } from "@/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/ui/dialog";
import { FieldShell } from "@/ui/fields/field-shell";
import { FormError } from "@/ui/fields/form-actions";
import { Input } from "@/ui/input";

import { deleteAccount } from "../actions/delete-account";
import { emailMatches } from "../email-matches";

/**
 * Asks for the address rather than a second click. Everything else destructive
 * here loses one record; this loses all of them, and a habit of pressing the red
 * button should not be enough.
 */
export function DeleteAccountDialog({ email }: { email: string }) {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [mismatch, setMismatch] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [isDeleting, startDeleting] = useTransition();

  const reset = () => {
    setTyped("");
    setMismatch(false);
    setProblem(null);
  };

  const confirm = () => {
    setProblem(null);

    if (!emailMatches(typed, email)) {
      setMismatch(true);
      return;
    }

    startDeleting(async () => {
      const result = await deleteAccount({ email: typed });

      if (result.kind === "mismatch") setMismatch(true);
      else setProblem("Your account could not be deleted. Nothing was changed.");
    });
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) reset();
      }}
    >
      {/* Outlined: the red tint cannot reach 4.5:1 on a card in dark. The button
          that does the thing is the solid one inside. */}
      <DialogTrigger render={<Button type="button" variant="outline" />}>
        Delete account
      </DialogTrigger>

      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Delete your account?</DialogTitle>
          <DialogDescription>
            Every application, contact, interview, note and reminder goes with it. This is permanent
            and nothing can be recovered.
          </DialogDescription>
        </DialogHeader>

        <form
          className="flex flex-col gap-4"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            confirm();
          }}
        >
          <FieldShell
            label="Type your email to confirm"
            description={email}
            messages={mismatch ? ["That is not the email on this account."] : []}
          >
            {(binding) => (
              <Input
                {...binding}
                type="email"
                autoComplete="off"
                value={typed}
                onChange={(event) => {
                  setTyped(event.target.value);
                  setMismatch(false);
                }}
              />
            )}
          </FieldShell>

          <FormError message={problem} />

          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              disabled={isDeleting}
              onClick={() => {
                setOpen(false);
                reset();
              }}
            >
              Cancel
            </Button>
            <Button type="submit" variant="destructiveSolid" disabled={isDeleting}>
              {isDeleting ? "Deleting…" : "Delete everything"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

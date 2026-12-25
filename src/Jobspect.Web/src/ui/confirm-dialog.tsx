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
import { FormError } from "@/ui/fields/form-actions";

export interface ConfirmDialogProps {
  /** The control that opens it. */
  trigger: React.ReactElement;
  title: string;
  /** What happens to whatever is not being removed, which is the real question. */
  description: string;
  confirmLabel: string;
  pendingLabel: string;
  /** Null when it worked, or what to say when it did not. */
  onConfirm: () => Promise<string | null>;
}

export function ConfirmDialog({
  trigger,
  title,
  description,
  confirmLabel,
  pendingLabel,
  onConfirm,
}: ConfirmDialogProps) {
  const [open, setOpen] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const confirm = () => {
    setProblem(null);
    startTransition(async () => {
      const refused = await onConfirm();
      if (refused === null) setOpen(false);
      else setProblem(refused);
    });
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setProblem(null);
      }}
    >
      <DialogTrigger render={trigger} />

      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        <FormError message={problem} />

        <DialogFooter>
          <Button
            type="button"
            variant="ghost"
            disabled={isPending}
            onClick={() => {
              setOpen(false);
            }}
          >
            Cancel
          </Button>
          <Button type="button" variant="destructiveSolid" disabled={isPending} onClick={confirm}>
            {isPending ? pendingLabel : confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

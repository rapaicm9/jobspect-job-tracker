"use client";

// Client-owned for the key: it has to be minted where the user commits and
// survive until the purchase is known to have gone through.

import { useRef, useState, useTransition } from "react";

import { newIdempotencyKey } from "@/lib/idempotency";
import { Button } from "@/ui/button";
import { FormError } from "@/ui/fields/form-actions";

import { purchasePro, type PurchaseProResult } from "../actions/purchase-pro";

const PROBLEMS: Record<Exclude<PurchaseProResult["kind"], "unlocked">, string> = {
  declined: "The payment did not go through, and nothing was charged.",
  "in-flight": "This is still being processed. Give it a moment, then reload the page.",
  failed: "Pro was not unlocked. Try again in a moment.",
};

export function UnlockButton() {
  const key = useRef<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const unlock = () => {
    // Kept across a failure whose outcome is unknown, so trying again cannot be
    // a second purchase. A decline is an answer, and the next try is a new one.
    key.current ??= newIdempotencyKey();
    const idempotencyKey = key.current;
    setProblem(null);

    startTransition(async () => {
      const result = await purchasePro({ idempotencyKey });
      if (result.kind === "unlocked") return;

      if (result.kind === "declined") key.current = null;
      setProblem(PROBLEMS[result.kind]);
    });
  };

  return (
    <div className="flex flex-col items-start gap-3">
      <Button type="button" disabled={isPending} onClick={unlock}>
        {isPending ? "Unlocking…" : "Unlock Pro"}
      </Button>
      <FormError message={problem} />
    </div>
  );
}

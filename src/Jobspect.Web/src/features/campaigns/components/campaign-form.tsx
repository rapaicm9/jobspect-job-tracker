"use client";

import { standardSchemaResolver } from "@hookform/resolvers/standard-schema";
import { useRef, useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";

import { UpgradePrompt } from "@/features/billing";
import { requiredText } from "@/lib/form-schema";
import { keyForIntent, type Intent } from "@/lib/idempotency";
import { FormActions, FormError } from "@/ui/fields/form-actions";
import { applyFieldErrors } from "@/ui/fields/server-errors";
import { TextField } from "@/ui/fields/text-field";

import { createCampaign, renameCampaign } from "../actions/manage-campaigns";

const schema = z.object({ name: requiredText("A name is required.") });

export interface CampaignFormProps {
  /** Null to open a new one. */
  campaign: { id: string; name: string } | null;
  onDone: () => void;
}

export function CampaignForm({ campaign, onDone }: CampaignFormProps) {
  const intent = useRef<Intent | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [locked, setLocked] = useState(false);
  const [isSaving, startSaving] = useTransition();

  const form = useForm<z.input<typeof schema>, unknown, z.output<typeof schema>>({
    resolver: standardSchemaResolver(schema),
    criteriaMode: "all",
    defaultValues: { name: campaign?.name ?? "" },
  });

  const save = ({ name }: z.output<typeof schema>) => {
    intent.current = keyForIntent(intent.current, name);
    const { key } = intent.current;
    setProblem(null);
    setLocked(false);

    startSaving(async () => {
      const result =
        campaign === null
          ? await createCampaign({ idempotencyKey: key, name })
          : await renameCampaign({ id: campaign.id, name });

      switch (result.kind) {
        case "saved":
          onDone();
          return;

        case "invalid": {
          const unplaced = applyFieldErrors(form.setError, result.fieldErrors, ["name"]);
          if (unplaced.length > 0) setProblem(unplaced.join(" "));
          return;
        }

        case "refused":
          if (result.code === "campaign.name_taken") {
            form.setError("name", { type: "server", message: result.detail });
          } else {
            setProblem(result.detail);
          }
          return;

        case "locked":
          setLocked(true);
          return;

        case "in-flight":
          setProblem("This is still being saved. Give it a moment.");
          return;

        case "gone":
          setProblem("This campaign no longer exists.");
          return;

        case "unavailable":
          setProblem(result.message);
          return;

        case "failed":
          setProblem("The campaign was not saved. Try again in a moment.");
      }
    });
  };

  return (
    <form
      onSubmit={(event) => void form.handleSubmit(save)(event)}
      className="flex flex-col gap-4"
      noValidate
    >
      <TextField control={form.control} name="name" label="Name" />
      <FormError message={problem} />
      {locked && (
        <div role="alert">
          <UpgradePrompt entitlement="MultipleCampaigns" />
        </div>
      )}
      <FormActions
        submitLabel={campaign === null ? "Create campaign" : "Save name"}
        pendingLabel="Saving…"
        pending={isSaving}
        onCancel={onDone}
      />
    </form>
  );
}

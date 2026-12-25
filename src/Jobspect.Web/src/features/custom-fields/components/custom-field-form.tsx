"use client";

import { standardSchemaResolver } from "@hookform/resolvers/standard-schema";
import { useRef, useState, useTransition } from "react";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";

import type { CustomFieldDefinition } from "@/features/applications";
import { UpgradePrompt } from "@/features/billing";
import { CUSTOM_FIELD_TYPES } from "@/lib/enums";
import { requiredChoice, requiredText } from "@/lib/form-schema";
import { keyForIntent, type Intent } from "@/lib/idempotency";
import { FormActions, FormError } from "@/ui/fields/form-actions";
import { SelectField } from "@/ui/fields/select-field";
import { applyFieldErrors } from "@/ui/fields/server-errors";
import { TextField } from "@/ui/fields/text-field";
import { TextareaField } from "@/ui/fields/textarea-field";

import { createCustomField, updateCustomField } from "../actions/manage-custom-fields";
import { FIELD_TYPE_LABEL, takesOptions, toOptions } from "../field-types";

const schema = z.object({
  label: requiredText("A name is required."),
  type: requiredChoice(CUSTOM_FIELD_TYPES, "Choose what kind of answer it takes."),
  options: z.string(),
});

export interface CustomFieldFormProps {
  /** Null to define a new one. */
  field: CustomFieldDefinition | null;
  onDone: () => void;
}

export function CustomFieldForm({ field, onDone }: CustomFieldFormProps) {
  const intent = useRef<Intent | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [locked, setLocked] = useState(false);
  const [isSaving, startSaving] = useTransition();

  const form = useForm<z.input<typeof schema>, unknown, z.output<typeof schema>>({
    resolver: standardSchemaResolver(schema),
    criteriaMode: "all",
    defaultValues: {
      label: field?.label ?? "",
      type: field?.type ?? null,
      options: field?.options.join("\n") ?? "",
    },
  });

  const type = useWatch({ control: form.control, name: "type" });

  const save = (values: z.output<typeof schema>) => {
    // Typed and then hidden by choosing another type is not an answer to send.
    const options = takesOptions(values.type) ? toOptions(values.options) : [];
    setProblem(null);
    setLocked(false);

    startSaving(async () => {
      let result;
      if (field === null) {
        const body = { label: values.label, type: values.type, options };
        intent.current = keyForIntent(intent.current, JSON.stringify(body));
        result = await createCustomField({ idempotencyKey: intent.current.key, body });
      } else {
        result = await updateCustomField({
          id: field.id,
          body: { label: values.label, options, isArchived: field.isArchived },
        });
      }

      switch (result.kind) {
        case "saved":
          onDone();
          return;

        case "invalid": {
          const unplaced = applyFieldErrors(form.setError, result.fieldErrors, [
            "label",
            "type",
            "options",
          ]);
          if (unplaced.length > 0) setProblem(unplaced.join(" "));
          return;
        }

        case "refused":
          if (result.code === "custom_field.label_taken") {
            form.setError("label", { type: "server", message: result.detail });
          } else if (result.code === "custom_field.options_invalid") {
            form.setError("options", { type: "server", message: result.detail });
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
          setProblem("This field no longer exists.");
          return;

        case "unavailable":
          setProblem(result.message);
          return;

        case "failed":
          setProblem("The field was not saved. Try again in a moment.");
      }
    });
  };

  return (
    <form
      onSubmit={(event) => void form.handleSubmit(save)(event)}
      className="flex flex-col gap-4"
      noValidate
    >
      <TextField control={form.control} name="label" label="Name" />

      {field === null && (
        <SelectField
          control={form.control}
          name="type"
          label="Kind of answer"
          placeholder="Choose one"
          description="This cannot be changed later."
          options={CUSTOM_FIELD_TYPES.map((value) => ({ value, label: FIELD_TYPE_LABEL[value] }))}
        />
      )}

      {takesOptions(type) && (
        <TextareaField
          control={form.control}
          name="options"
          label="Choices"
          rows={5}
          description={
            field === null
              ? "One on each line, in the order to offer them."
              : "One on each line. Answers already given keep a choice you remove."
          }
        />
      )}

      <FormError message={problem} />
      {locked && (
        <div role="alert">
          <UpgradePrompt entitlement="CustomFields" />
        </div>
      )}
      <FormActions
        submitLabel={field === null ? "Create field" : "Save field"}
        pendingLabel="Saving…"
        pending={isSaving}
        onCancel={onDone}
      />
    </form>
  );
}

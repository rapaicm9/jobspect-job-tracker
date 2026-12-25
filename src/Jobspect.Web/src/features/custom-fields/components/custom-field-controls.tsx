"use client";

import { useState, useTransition } from "react";

import type { CustomFieldDefinition } from "@/features/applications";
import { Button } from "@/ui/button";
import { PanelFormDialog } from "@/ui/panel-form-dialog";

import { updateCustomField } from "../actions/manage-custom-fields";

import { CustomFieldForm } from "./custom-field-form";

export function NewCustomFieldButton() {
  return (
    <PanelFormDialog
      triggerLabel="New field"
      title="New field"
      description="It appears on every application, to fill in or leave blank."
    >
      {(onDone) => <CustomFieldForm field={null} onDone={onDone} />}
    </PanelFormDialog>
  );
}

/** No confirmation on archiving: it keeps every answer and can be undone here. */
export function CustomFieldRowControls({ field }: { field: CustomFieldDefinition }) {
  const [problem, setProblem] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const toggleArchived = () => {
    setProblem(null);
    startTransition(async () => {
      const result = await updateCustomField({
        id: field.id,
        body: { label: field.label, options: field.options, isArchived: !field.isArchived },
      });

      if (result.kind === "saved") return;
      // Restoring onto a name taken meanwhile is the likely one, and the API's
      // sentence says which.
      setProblem(
        result.kind === "refused"
          ? result.detail
          : result.kind === "unavailable"
            ? result.message
            : "That did not work. Try again.",
      );
    });
  };

  return (
    <div className="flex flex-col items-start gap-1 sm:items-end">
      <div className="flex items-center gap-2">
        <PanelFormDialog
          triggerLabel="Edit"
          subject={field.label}
          title={`Edit ${field.label}`}
          description="Changes show on every application."
        >
          {(onDone) => <CustomFieldForm field={field} onDone={onDone} />}
        </PanelFormDialog>

        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={isPending}
          onClick={toggleArchived}
        >
          {field.isArchived ? "Restore" : "Archive"}
          <span className="sr-only"> {field.label}</span>
        </Button>
      </div>

      {problem !== null && (
        <p role="alert" className="text-sm text-destructive">
          {problem}
        </p>
      )}
    </div>
  );
}

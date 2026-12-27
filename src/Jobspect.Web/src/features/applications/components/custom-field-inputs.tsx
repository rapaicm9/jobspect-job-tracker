"use client";

// Beside the forms' own fields rather than registered with them. Those are known
// when the form is written; these are named, typed and counted by the account.

import Link from "next/link";
import { useState } from "react";

import { UpgradePrompt } from "@/features/billing";
import { Checkbox } from "@/ui/checkbox";
import { FieldLegend, FieldSet } from "@/ui/field";
import { FieldSetShell, FieldShell } from "@/ui/fields/field-shell";
import { Input } from "@/ui/input";
import { Label } from "@/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/ui/select";

import type { CustomFieldDefinition } from "../custom-field-answers";
import {
  answerableFields,
  choicesFor,
  NO,
  readDrafts,
  toDrafts,
  YES,
  type Draft,
  type Drafts,
} from "../custom-field-drafts";

const NOT_SET = "Not set";

export interface CustomFieldDrafts {
  fields: CustomFieldDefinition[];
  stored: Record<string, unknown>;
  drafts: Drafts;
  errors: Record<string, string>;
  set: (id: string, draft: Draft) => void;
  /** The map to send, or null when something has to be corrected first. */
  read: () => Record<string, unknown> | null;
}

export function useCustomFieldDrafts(
  definitions: readonly CustomFieldDefinition[],
  stored: Record<string, unknown>,
): CustomFieldDrafts {
  const fields = answerableFields(definitions);
  const [drafts, setDrafts] = useState(() => toDrafts(fields, stored));
  const [errors, setErrors] = useState<Record<string, string>>({});

  return {
    fields,
    stored,
    drafts,
    errors,
    set: (id, draft) => {
      setDrafts((current) => ({ ...current, [id]: draft }));
      setErrors((current) =>
        Object.fromEntries(Object.entries(current).filter(([other]) => other !== id)),
      );
    },
    read: () => {
      const result = readDrafts(fields, stored, drafts);
      setErrors(result.errors);
      return Object.keys(result.errors).length === 0 ? result.answers : null;
    },
  };
}

export interface CustomFieldInputsProps {
  custom: CustomFieldDrafts;
  /** Recording an answer is paid. What is already recorded shows either way. */
  entitled: boolean;
  /** The definitions could not be read, so there is nothing to draw. */
  unavailable: boolean;
}

export function CustomFieldInputs({ custom, entitled, unavailable }: CustomFieldInputsProps) {
  return (
    <FieldSet>
      <FieldLegend variant="label">Your fields</FieldLegend>

      {!entitled ? (
        <UpgradePrompt entitlement="CustomFields">
          Fields of your own are part of Pro. Anything already in them is kept.
        </UpgradePrompt>
      ) : unavailable ? (
        <p className="text-sm text-muted-foreground">
          Your fields could not be loaded. Saving keeps what is in them.
        </p>
      ) : custom.fields.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Something missing from this form?{" "}
          <Link
            href="/settings/custom-fields"
            className="rounded-sm text-foreground underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-focus-ring"
          >
            Add a field of your own
          </Link>
        </p>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2">
          {custom.fields.map((field) => (
            <CustomFieldInput key={field.id} field={field} custom={custom} />
          ))}
        </div>
      )}
    </FieldSet>
  );
}

function CustomFieldInput({
  field,
  custom,
}: {
  field: CustomFieldDefinition;
  custom: CustomFieldDrafts;
}) {
  const draft = custom.drafts[field.id] ?? "";
  const error = custom.errors[field.id];
  const messages = error === undefined ? [] : [error];
  const set = (next: Draft) => {
    custom.set(field.id, next);
  };

  if (field.type === "MultiSelect") {
    const chosen = Array.isArray(draft) ? draft : [];

    return (
      <FieldSetShell legend={field.label} messages={messages}>
        {(binding) => (
          <div className="flex flex-col pointer-fine:gap-1">
            {choicesFor(field, custom.stored[field.id]).map((choice, index) => {
              const id = `${binding.id}-${String(index)}`;

              return (
                <div key={choice} className="flex min-h-(--target-min) items-center gap-2">
                  <Checkbox
                    id={id}
                    checked={chosen.includes(choice)}
                    onCheckedChange={(checked) => {
                      set(
                        checked ? [...chosen, choice] : chosen.filter((value) => value !== choice),
                      );
                    }}
                  />
                  <Label htmlFor={id} className="font-normal break-words">
                    {choice}
                  </Label>
                </div>
              );
            })}
          </div>
        )}
      </FieldSetShell>
    );
  }

  if (field.type === "SingleSelect" || field.type === "Checkbox") {
    const choices =
      field.type === "Checkbox" ? [YES, NO] : choicesFor(field, custom.stored[field.id]);

    return (
      <FieldShell label={field.label} messages={messages}>
        {(binding) => (
          <Select
            items={[
              { value: null, label: NOT_SET },
              ...choices.map((choice) => ({ value: choice, label: choice })),
            ]}
            value={typeof draft === "string" && draft !== "" ? draft : null}
            onValueChange={set}
          >
            <SelectTrigger {...binding} className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={null}>{NOT_SET}</SelectItem>
              {choices.map((choice) => (
                <SelectItem key={choice} value={choice}>
                  {choice}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </FieldShell>
    );
  }

  return (
    <FieldShell label={field.label} messages={messages}>
      {(binding) => (
        <Input
          {...binding}
          type={field.type === "Date" ? "date" : field.type === "Url" ? "url" : "text"}
          inputMode={field.type === "Number" ? "decimal" : undefined}
          placeholder={field.type === "Url" ? "https://" : undefined}
          className={field.type === "Date" ? "w-fit" : undefined}
          value={typeof draft === "string" ? draft : ""}
          onChange={(event) => {
            set(event.target.value);
          }}
        />
      )}
    </FieldShell>
  );
}

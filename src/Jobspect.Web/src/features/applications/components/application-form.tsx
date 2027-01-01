"use client";

// Client-owned because the whole point is state that survives a refusal: a form
// that re-rendered from the server on every failed submit would throw away
// fourteen fields to report one.

import { standardSchemaResolver } from "@hookform/resolvers/standard-schema";
import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useState, useTransition } from "react";
import { useForm } from "react-hook-form";

import { UpgradePrompt } from "@/features/billing";
import type { PlanTier } from "@/lib/enums";
import { DateField } from "@/ui/fields/date-field";
import { FormActions, FormError } from "@/ui/fields/form-actions";
import { MoneyField } from "@/ui/fields/money-field";
import { SelectField } from "@/ui/fields/select-field";
import { applyFieldErrors } from "@/ui/fields/server-errors";
import { TextField } from "@/ui/fields/text-field";

import { updateApplication } from "../actions/update-application";
import type { ApplicationDetail } from "../application-detail";
import {
  applicationFormSchema,
  toFormValues,
  type ApplicationFormInput,
  type ApplicationFormOutput,
} from "../application-form-schema";
import type { CustomFieldDefinition } from "../custom-field-answers";
import { toUpdateRequest } from "../to-update-request";

import { CustomFieldInputs, useCustomFieldDrafts } from "./custom-field-inputs";

/** Every field this form renders, so a refusal naming another one is not lost. */
const FIELDS = [
  "role",
  "companyName",
  "source",
  "location",
  "postingUrl",
  "cvLabel",
  "coverLetterLabel",
  "workMode",
  "appliedDate",
  "applicationDeadline",
  "offerDecisionDeadline",
  "compensation",
] as const;

const GENERIC = "That change has not been saved. Nothing was altered - please try again.";

export interface ApplicationFormProps {
  application: ApplicationDetail;
  /** Null when they could not be read, which keeps every answer as it is. */
  definitions: readonly CustomFieldDefinition[] | null;
  tier: PlanTier | null;
  workModes: readonly string[];
  /**
   * Read by whatever opened this form, so the request is a consequence of the
   * user's click rather than of a render. Empty is a valid answer and leaves an
   * ordinary text box behind.
   */
  sourceSuggestions: readonly string[];
  /** The field it was opened for, when it was opened for one. */
  startAt?: (typeof FIELDS)[number];
  onDone: () => void;
}

export function ApplicationForm({
  application,
  definitions,
  tier,
  workModes,
  sourceSuggestions,
  startAt,
  onDone,
}: ApplicationFormProps) {
  const router = useRouter();

  const [problem, setProblem] = useState<string | null>(null);
  const [locked, setLocked] = useState(false);
  const [isSaving, startSaving] = useTransition();

  const custom = useCustomFieldDrafts(definitions ?? [], application.customFields);

  const form = useForm<ApplicationFormInput, unknown, ApplicationFormOutput>({
    resolver: standardSchemaResolver(applicationFormSchema),
    // A field can break several rules at once, and only this reports more than
    // the first of them.
    criteriaMode: "all",
    defaultValues: toFormValues(application),
  });

  const begin = useEffectEvent(() => {
    if (startAt !== undefined) form.setFocus(startAt);
  });
  useEffect(() => {
    begin();
  }, []);

  const editable = application.stage === "Offer";

  const save = (values: ApplicationFormOutput) => {
    setLocked(false);

    const answers = custom.read();
    if (answers === null) {
      setProblem("Check your own fields below. Nothing was saved.");
      return;
    }

    setProblem(null);

    startSaving(async () => {
      const result = await updateApplication({
        applicationId: application.id,
        body: toUpdateRequest(application, values, {
          tier,
          definitions: definitions ?? [],
          answers,
        }),
      });

      switch (result.kind) {
        case "saved":
          // The header, the facts and the last-updated instant are all server
          // rendered, and the action has already invalidated this route - so the
          // refreshed tree arrives with the action's own response and closing the
          // form is all there is left to do. Nothing touches the timeline: an
          // edit writes no activity entry.
          onDone();
          return;

        case "invalid": {
          const unplaced = applyFieldErrors(form.setError, result.fieldErrors, FIELDS);
          if (unplaced.length > 0) setProblem(unplaced.join(" "));
          return;
        }

        case "refused":
          // The API named the field and wrote the sentence. It knows which value
          // it refused better than a reconstruction here would.
          if ((FIELDS as readonly string[]).includes(result.field)) {
            form.setError(result.field as (typeof FIELDS)[number], {
              type: "server",
              message: result.detail,
            });
          } else {
            setProblem(result.detail);
          }
          return;

        case "not-entitled":
          // The plan moved under an open form, or this build read a tier it did
          // not recognise and sent the answers anyway. Nothing was changed, which
          // is the whole reason that guess errs this way.
          setLocked(true);
          return;

        case "gone":
          setProblem("This application no longer exists.");
          router.refresh();
          return;

        case "unavailable":
          setProblem(result.message);
          return;

        case "failed":
          setProblem(GENERIC);
      }
    });
  };

  return (
    <form onSubmit={form.handleSubmit(save)} className="flex flex-col gap-5" noValidate>
      <div className="grid gap-5 sm:grid-cols-2">
        <TextField control={form.control} name="role" label="Role" />
        <TextField
          control={form.control}
          name="companyName"
          label="Company"
          description="Leave it as it is to keep the company on record, or type another to move it."
        />

        <DateField control={form.control} name="appliedDate" label="Applied" />
        <DateField control={form.control} name="applicationDeadline" label="Application deadline" />

        <DateField
          control={form.control}
          name="offerDecisionDeadline"
          label="Offer decision by"
          readOnly={!editable}
          description={
            editable
              ? undefined
              : "Only editable while the application is at Offer, so this keeps the date it was given."
          }
        />

        <SelectField
          control={form.control}
          name="workMode"
          label="Work mode"
          options={workModes.map((mode) => ({ value: mode, label: mode }))}
        />

        <TextField control={form.control} name="location" label="Location" />
        <TextField
          control={form.control}
          name="source"
          label="Source"
          suggestions={sourceSuggestions}
          description="Where this came from. Anything you have used before is offered as you type."
        />

        <TextField control={form.control} name="cvLabel" label="CV" />
        <TextField control={form.control} name="coverLetterLabel" label="Cover letter" />

        <TextField
          control={form.control}
          name="postingUrl"
          label="Posting"
          type="url"
          placeholder="https://"
        />
      </div>

      <MoneyField control={form.control} name="compensation" legend="Compensation" />

      <CustomFieldInputs
        custom={custom}
        entitled={tier !== "Free"}
        unavailable={definitions === null}
      />

      <FormError message={problem} />
      {locked && (
        <div role="alert">
          <UpgradePrompt entitlement="CustomFields">
            Custom fields are part of Pro, so this change was not saved. Nothing was altered.
          </UpgradePrompt>
        </div>
      )}

      <FormActions
        submitLabel="Save changes"
        pendingLabel="Saving…"
        pending={isSaving}
        onCancel={onDone}
      />
    </form>
  );
}

"use client";

import { useQueryStates } from "nuqs";
import { useState, useTransition } from "react";

import { UpgradePrompt } from "@/features/billing";
import { cn } from "@/lib/utils";
import { Button } from "@/ui/button";
import { Input } from "@/ui/input";
import { NativeSelect } from "@/ui/native-select";

import type { CustomFieldDefinition } from "../custom-field-answers";
import { filterParsers } from "../filters";

export interface CustomFieldFilterProps {
  /** Null when they could not be read. */
  definitions: readonly CustomFieldDefinition[] | null;
  entitled: boolean;
}

/**
 * Narrowing to one answer of one of the account's own fields.
 *
 * Shown to everybody and disabled without the plan, because hiding it would
 * teach a free account that the feature does not exist. Exact matches only,
 * which is all the API offers. Archived fields are included: they hold real
 * answers.
 */
export function CustomFieldFilter({ definitions, entitled }: CustomFieldFilterProps) {
  const [isPending, startTransition] = useTransition();
  const [filters, setFilters] = useQueryStates(
    {
      customFieldId: filterParsers.customFieldId,
      customFieldValue: filterParsers.customFieldValue,
    },
    { shallow: false, startTransition },
  );
  // Chosen, but with no value to match yet, which is not a filter.
  const [picked, setPicked] = useState<string | null>(null);

  const fields = (definitions ?? []).filter(({ type }) => type !== null);
  // Nothing to filter by, and Settings is where that changes. Said there rather
  // than on every visit to this list.
  if (entitled && fields.length === 0) return null;

  const active = entitled ? filters.customFieldId : null;
  const field = fields.find(({ id }) => id === (picked ?? active));

  const clear = () => {
    setPicked(null);
    if (active !== null) void setFilters({ customFieldId: null, customFieldValue: null });
  };

  const apply = (value: string) => {
    if (field === undefined || value.trim() === "") return;
    setPicked(null);
    void setFilters({ customFieldId: field.id, customFieldValue: value.trim() });
  };

  return (
    <fieldset
      disabled={!entitled}
      aria-busy={isPending}
      className={cn("flex flex-wrap items-center gap-2", isPending && "opacity-60")}
    >
      <legend className="sr-only">Filter by one of your fields</legend>
      <span className="text-sm text-muted-foreground" aria-hidden="true">
        Your fields
      </span>

      <NativeSelect
        aria-label="Field"
        value={field?.id ?? ""}
        onChange={(event) => {
          if (event.target.value === "") clear();
          else setPicked(event.target.value);
        }}
      >
        <option value="">Any</option>
        {fields.map(({ id, label, isArchived }) => (
          <option key={id} value={id}>
            {isArchived ? `${label} (archived)` : label}
          </option>
        ))}
      </NativeSelect>

      {entitled && field !== undefined && (
        <ValueControl
          // A new field, or a filter changed by a link, starts from its own value.
          key={`${field.id}:${field.id === active ? (filters.customFieldValue ?? "") : ""}`}
          field={field}
          value={field.id === active ? (filters.customFieldValue ?? "") : ""}
          onApply={apply}
        />
      )}

      {active !== null && (
        <Button type="button" size="sm" variant="ghost" onClick={clear}>
          Clear<span className="sr-only"> your fields filter</span>
        </Button>
      )}

      {!entitled && (
        <UpgradePrompt entitlement="CustomFields">
          Filtering by your own fields is part of Pro.
        </UpgradePrompt>
      )}
    </fieldset>
  );
}

interface ValueControlProps {
  field: CustomFieldDefinition;
  value: string;
  onApply: (value: string) => void;
}

/** Choices apply as they are made. Anything typed waits to be finished. */
function ValueControl({ field, value, onApply }: ValueControlProps) {
  const [typed, setTyped] = useState(value);

  const choices =
    field.type === "Checkbox"
      ? [
          { value: "true", label: "Yes" },
          { value: "false", label: "No" },
        ]
      : field.type === "SingleSelect" || field.type === "MultiSelect"
        ? field.options.map((option) => ({ value: option, label: option }))
        : null;

  if (choices !== null) {
    return (
      <NativeSelect
        aria-label={`${field.label} is`}
        value={value}
        onChange={(event) => {
          onApply(event.target.value);
        }}
      >
        <option value="" disabled>
          Choose an answer
        </option>
        {/* One withdrawn since, that a link still names. */}
        {value !== "" && !choices.some((choice) => choice.value === value) && (
          <option value={value}>{value}</option>
        )}
        {choices.map((choice) => (
          <option key={choice.value} value={choice.value}>
            {choice.label}
          </option>
        ))}
      </NativeSelect>
    );
  }

  return (
    <form
      className="flex items-center gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        onApply(typed);
      }}
    >
      <Input
        type={field.type === "Date" ? "date" : "text"}
        inputMode={field.type === "Number" ? "decimal" : undefined}
        aria-label={`${field.label} is exactly`}
        placeholder={field.type === "Date" ? undefined : "Exact answer"}
        className="w-44"
        value={typed}
        onChange={(event) => {
          setTyped(event.target.value);
        }}
      />
      <Button type="submit" size="sm" variant="outline">
        Apply
      </Button>
    </form>
  );
}

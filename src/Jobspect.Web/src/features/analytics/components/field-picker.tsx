"use client";

// Client-owned because choosing rewrites the URL, which is where the choice lives
// so that a link carries it.

import { debounce, parseAsString, useQueryState } from "nuqs";
import { useTransition } from "react";

import { NativeSelect } from "@/ui/native-select";

/** Arrow keys on a closed select pass through every choice on the way to one. */
const SETTLES_AFTER = debounce(250);

export interface FieldPickerProps {
  fields: { id: string; label: string }[];
  /** What the server drew. Empty when the URL names a field that is not here. */
  selected: string;
}

export function FieldPicker({ fields, selected }: FieldPickerProps) {
  const [, startTransition] = useTransition();
  const [chosen, setField] = useQueryState(
    "field",
    // The chart is drawn on the server, so a new choice has to reach it.
    parseAsString.withOptions({ shallow: false, startTransition, limitUrlUpdates: SETTLES_AFTER }),
  );
  // What was chosen, from the moment it was. Waiting for the chart to say so puts
  // the old name back, which looks like a refusal.
  const shown = fields.some(({ id }) => id === chosen) && chosen !== null ? chosen : selected;

  return (
    <div className="flex max-w-full min-w-0 items-center gap-2 print:hidden">
      <label htmlFor="chart-field" className="text-sm text-muted-foreground">
        Field
      </label>
      <NativeSelect
        id="chart-field"
        value={shown}
        onChange={(event) => void setField(event.target.value)}
        className="max-w-56"
      >
        {shown === "" && (
          <option value="" disabled>
            Choose a field
          </option>
        )}
        {fields.map(({ id, label }) => (
          <option key={id} value={id}>
            {label}
          </option>
        ))}
      </NativeSelect>
    </div>
  );
}

"use client";

// Client-owned because choosing rewrites the URL, which is where the choice lives
// so that a link carries it.

import { parseAsString, useQueryState } from "nuqs";
import { useTransition } from "react";

import { cn } from "@/lib/utils";

export interface FieldPickerProps {
  fields: { id: string; label: string }[];
  /** What the server drew. Empty when the URL names a field that is not here. */
  selected: string;
}

export function FieldPicker({ fields, selected }: FieldPickerProps) {
  const [isPending, startTransition] = useTransition();
  const [, setField] = useQueryState(
    "field",
    // The chart is drawn on the server, so a new choice has to reach it.
    parseAsString.withOptions({ shallow: false, startTransition }),
  );

  return (
    <div className={cn("flex items-center gap-2", isPending && "opacity-60")} aria-busy={isPending}>
      <label htmlFor="chart-field" className="text-sm text-muted-foreground">
        Field
      </label>
      <select
        id="chart-field"
        value={selected}
        onChange={(event) => void setField(event.target.value)}
        className={cn(
          "h-(--control-height-md) min-h-(--target-min) max-w-56 rounded-lg border border-border bg-background px-2 text-sm text-foreground",
          "outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
        )}
      >
        {selected === "" && (
          <option value="" disabled>
            Choose a field
          </option>
        )}
        {fields.map(({ id, label }) => (
          <option key={id} value={id}>
            {label}
          </option>
        ))}
      </select>
    </div>
  );
}

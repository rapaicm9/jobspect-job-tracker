"use client";

// Client-owned because choosing one is something to answer.

import { cn } from "@/lib/utils";
import { buttonVariants } from "@/ui/button";

export interface RadioChipsProps<Value extends string> {
  label: string;
  /** Tells this set from every other on the page. */
  name: string;
  options: readonly { value: Value; label: string }[];
  /** Null when none of them says how things are. */
  value: Value | null;
  onChange: (value: Value) => void;
  size?: "default" | "sm";
  className?: string;
  optionClassName?: string;
}

/**
 * One of a few, all on show. What is on is told by its text as well as by its fill.
 *
 * The platform's own radios under the looks of a button, because picking one puts the
 * others off. Buttons that are each pressed or not say nothing of that, and give a
 * keyboard as many stops as there are choices.
 */
export function RadioChips<Value extends string>({
  label,
  name,
  options,
  value,
  onChange,
  size = "default",
  className,
  optionClassName,
}: RadioChipsProps<Value>) {
  return (
    <div role="radiogroup" aria-label={label} className={cn("flex gap-1", className)}>
      {options.map((option) => {
        const isOn = option.value === value;

        return (
          <label
            key={option.value}
            className={cn(
              buttonVariants({ variant: isOn ? "secondary" : "ghost", size }),
              "relative cursor-default has-focus-visible:border-ring has-focus-visible:ring-3 has-focus-visible:ring-focus-ring forced-colors:has-checked:underline forced-colors:has-focus-visible:outline-2",
              !isOn && "text-muted-foreground",
              optionClassName,
            )}
          >
            <input
              type="radio"
              className="sr-only"
              name={name}
              value={option.value}
              checked={isOn}
              onChange={() => {
                onChange(option.value);
              }}
            />
            {option.label}
          </label>
        );
      })}
    </div>
  );
}

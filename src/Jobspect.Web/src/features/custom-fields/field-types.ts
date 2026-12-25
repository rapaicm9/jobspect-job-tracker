import type { CustomFieldType } from "@/lib/enums";

export const FIELD_TYPE_LABEL: Record<CustomFieldType, string> = {
  Text: "Text",
  Number: "Number",
  Date: "Date",
  Checkbox: "Yes or no",
  SingleSelect: "One choice from a list",
  MultiSelect: "Several choices from a list",
  Url: "Link",
};

/** The two that are nothing without a list to choose from. */
export function takesOptions(type: CustomFieldType | null): boolean {
  return type === "SingleSelect" || type === "MultiSelect";
}

/** One option a line, which is the only thing an option cannot contain. */
export function toOptions(text: string): string[] {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "");
}

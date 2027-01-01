import { ACTIVE_STAGES } from "@/lib/enums";

import type { CustomFieldDefinition } from "./custom-field-answers";
import { outcomesOf, showOf, type ApplicationFilters, type Show } from "./filters";

export const SHOW_LABEL: Record<Show, string> = {
  all: "All",
  active: "Active",
  closed: "Closed",
};

/** "Team: Platform", or null when the list is not narrowed by a field. */
export function fieldFilterName(
  { customFieldId, customFieldValue }: ApplicationFilters,
  definitions: readonly CustomFieldDefinition[],
): string | null {
  if (customFieldId === null || customFieldValue === null) return null;

  const field = definitions.find(({ id }) => id === customFieldId);
  // Without its definition a field has no name here, and it is narrowing the list still.
  if (field === undefined) return "One of your fields";

  const value =
    field.type !== "Checkbox" ? customFieldValue : customFieldValue === "true" ? "Yes" : "No";

  return `${field.label}: ${value}`;
}

/** What is narrowing the list apart from a search, in the words on the controls. */
export function filterNames(
  filters: ApplicationFilters,
  definitions: readonly CustomFieldDefinition[],
): string[] {
  const show = showOf(filters);
  const outcomes = outcomesOf(filters);
  const field = fieldFilterName(filters, definitions);

  return [
    ...(show === null ? filters.stage : outcomes.length > 0 ? outcomes : []),
    ...(outcomes.length === 0 && (show === "active" || show === "closed")
      ? [SHOW_LABEL[show]]
      : []),
    ...ACTIVE_STAGES.filter((stage) => filters.lane.includes(stage)),
    ...(field === null ? [] : [field]),
  ];
}

const together = new Intl.ListFormat("en-GB", { type: "conjunction" });

/** Why the list is empty, naming whatever made it so. */
export function nothingFound(
  filters: ApplicationFilters,
  definitions: readonly CustomFieldDefinition[],
): string {
  const words = (filters.query ?? "").trim();
  const names = filterNames(filters, definitions);

  if (names.length === 0) return `Nothing matches “${words}”.`;

  return words === ""
    ? `No applications match ${together.format(names)}.`
    : `Nothing matches “${words}” in ${together.format(names)}.`;
}

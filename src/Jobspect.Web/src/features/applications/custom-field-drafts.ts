import type { CustomFieldDefinition } from "./custom-field-answers";

/**
 * One answer while it is being typed.
 *
 * Text for anything typed, null for a choice not made, a list for several.
 * A yes-or-no field is a choice too: "no" and "not answered" are different facts
 * and a checkbox can only draw one of them.
 */
export type Draft = string | null | string[];
export type Drafts = Record<string, Draft>;

export const YES = "Yes";
export const NO = "No";

/** The fields a form offers. Archived ones take no answers, and one of a kind
 * this build does not know has no input to draw. */
export function answerableFields(
  definitions: readonly CustomFieldDefinition[],
): CustomFieldDefinition[] {
  return definitions.filter(({ isArchived, type }) => !isArchived && type !== null);
}

function toDraft({ type }: CustomFieldDefinition, stored: unknown): Draft {
  switch (type) {
    case "SingleSelect":
      return typeof stored === "string" ? stored : null;
    case "Checkbox":
      return typeof stored === "boolean" ? (stored ? YES : NO) : null;
    case "MultiSelect":
      return Array.isArray(stored) ? stored.filter((member) => typeof member === "string") : [];
    default:
      return typeof stored === "string" || typeof stored === "number" ? String(stored) : "";
  }
}

export function toDrafts(
  fields: readonly CustomFieldDefinition[],
  stored: Record<string, unknown>,
): Drafts {
  return Object.fromEntries(fields.map((field) => [field.id, toDraft(field, stored[field.id])]));
}

/**
 * What a choice field offers: its options, and any choice already recorded that
 * has since been withdrawn. Without those, opening a form would quietly unpick
 * an answer.
 */
export function choicesFor(field: CustomFieldDefinition, stored: unknown): string[] {
  const held = toDraft(field, stored);
  const chosen = held === null ? [] : [held].flat();

  return [...field.options, ...chosen.filter((choice) => !field.options.includes(choice))];
}

function unchanged(a: Draft, b: Draft): boolean {
  return Array.isArray(a) && Array.isArray(b)
    ? a.length === b.length && a.every((member) => b.includes(member))
    : a === b;
}

export interface ReadDrafts {
  /** The whole map to send. A field left blank is absent, which clears it. */
  answers: Record<string, unknown>;
  /** By definition id. Empty when everything can be sent. */
  errors: Record<string, string>;
}

/**
 * The drafts as the API stores them.
 *
 * Starts from what is stored, because this replaces the map whole: an answer
 * with no input on the form has to be sent back or it is gone. An untouched one
 * is sent exactly as it came, so opening and saving a form changes nothing.
 */
export function readDrafts(
  fields: readonly CustomFieldDefinition[],
  stored: Record<string, unknown>,
  drafts: Drafts,
): ReadDrafts {
  const answers = { ...stored };
  const errors: Record<string, string> = {};

  for (const field of fields) {
    const draft = drafts[field.id];
    if (draft === undefined || unchanged(draft, toDraft(field, stored[field.id]))) continue;

    if (Array.isArray(draft)) {
      if (draft.length === 0) delete answers[field.id];
      else answers[field.id] = draft;
      continue;
    }

    const value = draft?.trim() ?? "";

    if (value === "") {
      delete answers[field.id];
    } else if (field.type === "Checkbox") {
      answers[field.id] = value === YES;
    } else if (field.type === "Number") {
      const number = Number(value);
      if (Number.isFinite(number)) answers[field.id] = number;
      else errors[field.id] = "Enter a number.";
    } else {
      answers[field.id] = value;
    }
  }

  return { answers, errors };
}

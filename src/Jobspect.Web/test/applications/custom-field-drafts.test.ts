import { describe, expect, it } from "vitest";

import type { CustomFieldDefinition } from "@/features/applications/custom-field-answers";
import {
  answerableFields,
  choicesFor,
  readDrafts,
  toDrafts,
  type Drafts,
} from "@/features/applications/custom-field-drafts";
import type { CustomFieldType } from "@/lib/enums";

function field(id: string, type: CustomFieldType | null, options: string[] = []) {
  return { id, label: id, type, options, isArchived: false } satisfies CustomFieldDefinition;
}

const FIELDS = [
  field("text", "Text"),
  field("number", "Number"),
  field("date", "Date"),
  field("url", "Url"),
  field("checkbox", "Checkbox"),
  field("single", "SingleSelect", ["Platform", "Product"]),
  field("multi", "MultiSelect", ["Go", "Rust"]),
];

const STORED = {
  text: "Series B",
  number: 3,
  date: "2026-09-01",
  url: "https://example.com",
  checkbox: false,
  single: "Platform",
  multi: ["Go", "Rust"],
};

function edit(changes: Drafts, stored: Record<string, unknown> = STORED) {
  return readDrafts(FIELDS, stored, { ...toDrafts(FIELDS, stored), ...changes });
}

describe("readDrafts", () => {
  it("sends back exactly what is stored when nothing was touched", () => {
    expect(edit({})).toEqual({ answers: STORED, errors: {} });
  });

  it("keeps an answer the form had no input for", () => {
    const stored = { ...STORED, unheard_of: { nested: true } };

    expect(edit({ text: "Series C" }, stored).answers).toEqual({ ...stored, text: "Series C" });
  });

  it("types each answer the way its field stores it", () => {
    expect(edit({ number: " 4.5 ", checkbox: "Yes", multi: ["Rust"] }).answers).toMatchObject({
      number: 4.5,
      checkbox: true,
      multi: ["Rust"],
    });
  });

  it("drops an answer that was cleared, whatever its kind", () => {
    const cleared = { text: " ", number: "", date: "", url: "", checkbox: null, single: null };

    expect(edit({ ...cleared, multi: [] }).answers).toEqual({});
  });

  it("never reads a blank number as zero, and keeps a real zero", () => {
    expect(edit({ number: "" }).answers).not.toHaveProperty("number");
    expect(edit({ number: "0" }).answers).toHaveProperty("number", 0);
  });

  it("names the field whose number is not one", () => {
    expect(edit({ number: "three" }).errors).toEqual({ number: "Enter a number." });
  });
});

describe("the fields offered", () => {
  it("leaves out archived ones and kinds this build does not know", () => {
    const fields = [
      field("a", "Text"),
      { ...field("b", "Text"), isArchived: true },
      field("c", null),
    ];

    expect(answerableFields(fields).map(({ id }) => id)).toEqual(["a"]);
  });

  it("still offers a recorded choice that has been withdrawn", () => {
    expect(choicesFor(field("s", "SingleSelect", ["Product"]), "Platform")).toEqual([
      "Product",
      "Platform",
    ]);
    expect(choicesFor(field("m", "MultiSelect", ["Go"]), ["Go", "Rust"])).toEqual(["Go", "Rust"]);
    expect(choicesFor(field("s", "SingleSelect", ["Product"]), undefined)).toEqual(["Product"]);
  });
});

import { expect, test, type Page } from "@playwright/test";

import { anEmail, registerThroughTheForm, seedCustomFields, seedPlan } from "./support";

function row(page: Page, label: string) {
  return page.getByRole("main").getByRole("listitem").filter({ hasText: label });
}

async function open(page: Page, tier: "Free" | "Pro", fields: Record<string, unknown>[] = []) {
  const email = anEmail();
  await registerThroughTheForm(page, email);
  await seedPlan(email, tier);
  await seedCustomFields(email, fields);
  await page.goto("/settings/custom-fields");
}

test("defines a field with choices, and edits them", async ({ page }) => {
  await open(page, "Pro");
  const dialog = page.getByRole("dialog");

  await page.getByRole("button", { name: "New field" }).click();
  await dialog.getByLabel("Name").fill("Team");
  await dialog.getByRole("button", { name: "Create field" }).click();
  await expect(dialog.getByText("Choose what kind of answer it takes.")).toBeVisible();

  await expect(dialog.getByLabel("Choices")).toHaveCount(0);
  await dialog.getByLabel("Kind of answer").click();
  await page.getByRole("option", { name: "One choice from a list" }).click();
  await dialog.getByRole("button", { name: "Create field" }).click();
  await expect(dialog.getByLabel("Choices")).toHaveAccessibleDescription(/at least one option/);

  await dialog.getByLabel("Choices").fill("Platform\n\n Product ");
  await dialog.getByRole("button", { name: "Create field" }).click();
  await expect(row(page, "Team")).toContainText("One choice from a list: Platform, Product");

  await page.getByRole("button", { name: "Edit Team" }).click();
  await expect(dialog.getByLabel("Kind of answer")).toHaveCount(0);
  await dialog.getByLabel("Choices").fill("Product");
  await dialog.getByRole("button", { name: "Save field" }).click();
  await expect(row(page, "Team")).toContainText("One choice from a list: Product");
});

test("archives and restores, and says when the name has been taken", async ({ page }) => {
  await open(page, "Pro", [{ label: "Team" }]);

  await page.getByRole("button", { name: "Archive Team" }).click();
  await expect(row(page, "Team")).toContainText("Archived");

  await page.getByRole("button", { name: "New field" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Name").fill("Team");
  await dialog.getByLabel("Kind of answer").click();
  await page.getByRole("option", { name: "Number" }).click();
  await dialog.getByRole("button", { name: "Create field" }).click();
  await expect(row(page, "Team")).toHaveCount(2);

  await page.getByRole("button", { name: "Restore Team" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("already exists");
});

test("on Free the fields are listed and nothing about them can change", async ({ page }) => {
  await open(page, "Free", [{ label: "Referral source" }]);

  await expect(row(page, "Referral source")).toContainText("Text");
  await expect(row(page, "Referral source").getByRole("button")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "New field" })).toHaveCount(0);
  await expect(page.getByText("Custom fields are part of Pro.")).toBeVisible();
});

import { expect, test } from "@playwright/test";

import { anEmail, failCalls, registerThroughTheForm, seedPlan } from "./support";

test("a Pro account turns follow-ups on, changes the wait and turns them off", async ({ page }) => {
  const email = anEmail();
  await registerThroughTheForm(page, email);
  await seedPlan(email, "Pro");
  await page.goto("/settings/follow-ups");

  const days = page.getByLabel("Days without a reply");
  await expect(days).toHaveValue("7");
  await page.getByRole("button", { name: "Turn on follow-ups" }).click();
  await expect(page.getByText("On, after 7 days")).toBeVisible();

  await days.fill("120");
  await page.getByRole("button", { name: "Save days" }).click();
  await expect(days).toHaveAccessibleDescription(/between 1 and 90/);

  await days.fill("1");
  await page.getByRole("button", { name: "Save days" }).click();
  await expect(page.getByText("On, after 1 day", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Turn off" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Turn off" }).click();
  await expect(page.getByText("Off", { exact: true })).toBeVisible();
});

test("without the plan it can still be seen and stopped, but not changed", async ({ page }) => {
  const email = anEmail();
  await registerThroughTheForm(page, email);
  await seedPlan(email, "Pro");
  await page.goto("/settings/follow-ups");
  await page.getByRole("button", { name: "Turn on follow-ups" }).click();
  await expect(page.getByText("On, after 7 days")).toBeVisible();

  // Under the open form first. The refusal says it in the form, unless the page
  // has already come back knowing the new plan and says it in the form's place.
  await seedPlan(email, "Free");
  await page.getByRole("button", { name: "Save days" }).click();
  await expect(page.getByText("Automatic follow-ups are part of Pro.")).toBeVisible();

  await page.reload();
  await expect(page.getByText("On, after 7 days")).toBeVisible();
  await expect(page.getByLabel("Days without a reply")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "See what Pro includes" })).toBeVisible();

  await failCalls(email, ["clear-rule"]);
  await page.getByRole("button", { name: "Turn off" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Turn off" }).click();
  await expect(dialog.getByRole("alert")).toContainText("were not turned off");
  await dialog.getByRole("button", { name: "Turn off" }).click();
  await expect(page.getByText("Off", { exact: true })).toBeVisible();
});

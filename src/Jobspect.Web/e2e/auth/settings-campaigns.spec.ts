import { expect, test, type Page } from "@playwright/test";

import {
  anEmail,
  failCalls,
  registerThroughTheForm,
  seedApplications,
  seedCampaign,
  seedPlan,
} from "./support";

function row(page: Page, name: string) {
  return page.getByRole("main").getByRole("listitem").filter({ hasText: name });
}

test("a Pro account opens, renames and deletes a campaign", async ({ page }) => {
  const email = anEmail();
  await registerThroughTheForm(page, email);
  await seedPlan(email, "Pro");
  await page.goto("/settings/campaigns");

  await page.getByRole("button", { name: "New campaign" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Name").fill("Job search");
  await dialog.getByRole("button", { name: "Create campaign" }).click();
  await expect(dialog.getByLabel("Name")).toHaveAccessibleDescription(/already exists/);

  await dialog.getByLabel("Name").fill("Contracting");
  await dialog.getByRole("button", { name: "Create campaign" }).click();
  await expect(row(page, "Contracting")).toBeVisible();

  await page.getByRole("button", { name: "Rename Contracting" }).click();
  await dialog.getByLabel("Name").fill("Freelance");
  await dialog.getByRole("button", { name: "Save name" }).click();
  await expect(row(page, "Freelance")).toBeVisible();

  await page.getByRole("button", { name: "Delete Freelance" }).click();
  await expect(dialog).toContainText("It holds no applications");
  await dialog.getByRole("button", { name: "Delete campaign" }).click();
  await expect(row(page, "Freelance")).toHaveCount(0);
});

test.describe("on Free", () => {
  test("offers no new one, but what is held can still be renamed and deleted", async ({ page }) => {
    const email = anEmail();
    await registerThroughTheForm(page, email);
    const id = await seedCampaign(email, "Contracting");
    await seedApplications(email, [{ campaignId: id, role: "Frontend Engineer" }]);
    await page.goto("/settings/campaigns");

    await expect(page.getByRole("button", { name: "New campaign" })).toHaveCount(0);
    await expect(page.getByText("Having more than one campaign is part of Pro.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Rename Job search" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Delete Job search" })).toHaveCount(0);

    await page.getByRole("button", { name: "Delete Contracting" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toContainText("Its 1 application will move to Job search.");
    await dialog.getByRole("button", { name: "Delete campaign" }).click();

    await expect(row(page, "Contracting")).toHaveCount(0);
    await expect(row(page, "Job search")).toContainText("1 application");
  });

  test("a refusal the screen did not expect names the capability", async ({ page }) => {
    const email = anEmail();
    await registerThroughTheForm(page, email);
    await seedPlan(email, "Pro");
    await page.goto("/settings/campaigns");
    await page.getByRole("button", { name: "New campaign" }).click();

    // The plan moves under an open form.
    await seedPlan(email, "Free");
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Name").fill("Contracting");
    await dialog.getByRole("button", { name: "Create campaign" }).click();

    // In the form, or in its place if the page came back knowing the new plan.
    await expect(
      page.getByText("Having more than one campaign is part of Pro.").first(),
    ).toBeVisible();
  });
});

test("a delete that fails leaves the campaign and says so", async ({ page }) => {
  const email = anEmail();
  await registerThroughTheForm(page, email);
  await seedCampaign(email, "Contracting");
  await page.goto("/settings/campaigns");
  await failCalls(email, ["delete-campaign"]);

  await page.getByRole("button", { name: "Delete Contracting" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Delete campaign" }).click();

  await expect(dialog.getByRole("alert")).toContainText("was not deleted");
});

test("a link to a deleted campaign opens on every campaign", async ({ page }) => {
  const email = anEmail();
  await registerThroughTheForm(page, email);
  await seedApplications(email, [{ role: "Frontend Engineer" }]);

  for (const path of ["/board", "/applications", "/analytics", "/applications/new"]) {
    await page.goto(`${path}?campaignId=99999999-9999-4999-8999-999999999999`);
    await expect(page).toHaveURL(new RegExp(`${path}$`));
  }

  await page.goto("/applications?stage=Applied&campaignId=99999999-9999-4999-8999-999999999999");
  await expect(page).toHaveURL(/\/applications\?stage=Applied$/);
  await expect(page.getByText("Frontend Engineer").first()).toBeVisible();
});

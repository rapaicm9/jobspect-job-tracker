import { expect, test, type Page } from "@playwright/test";

import {
  anEmail,
  failCalls,
  openPalette,
  registerThroughTheForm,
  seedApplications,
  seedCampaign,
} from "./support";

// Finding an application by name, from whichever screen the user is on. The commands
// beside it have their own specs in campaigns.spec.ts.

const LEARNING = "77777777-1111-4111-8111-111111111111";
const PRODUCT = "77777777-2222-4222-8222-222222222222";

function options(page: Page) {
  return page.getByRole("listbox").getByRole("option");
}

function type(page: Page, text: string) {
  return page.getByPlaceholder("Find an application, screen or campaign").fill(text);
}

async function openWith(page: Page, applications: Record<string, unknown>[]): Promise<string> {
  const email = anEmail();
  await registerThroughTheForm(page, email);
  await seedApplications(email, applications);
  await page.goto("/analytics");
  await openPalette(page);

  return email;
}

test("goes to an application by the words of its role and company", async ({ page }) => {
  await openWith(page, [
    { id: LEARNING, role: "Learning Designer", companyName: "Pinepoint", stage: "Applied" },
    { id: PRODUCT, role: "Product Designer", companyName: "Quillon", stage: "Rejected" },
  ]);

  // Closed ones as well: it was asked for by name.
  await type(page, "designer");
  await expect(options(page)).toHaveText([
    /Learning Designer at Pinepoint\s*Applied|Product Designer at Quillon\s*Rejected/,
    /Learning Designer at Pinepoint\s*Applied|Product Designer at Quillon\s*Rejected/,
  ]);

  await type(page, "quillon design");
  await expect(options(page)).toHaveCount(1);
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");

  await expect(page).toHaveURL(new RegExp(`/applications/${PRODUCT}$`));
  await expect(page.getByRole("dialog")).toBeHidden();
});

test("finds one outside the campaign being looked at", async ({ page }) => {
  const email = anEmail();
  await registerThroughTheForm(page, email);
  const second = await seedCampaign(email, "Contracting");
  await seedApplications(email, [{ id: LEARNING, role: "Learning Designer" }]);

  await page.goto(`/applications?campaignId=${second}`);
  await openPalette(page);
  await type(page, "learning");
  await options(page).filter({ hasText: "Learning Designer" }).click();

  await expect(page.getByRole("heading", { level: 1, name: "Learning Designer" })).toBeVisible();
});

test("keeps two of the same name apart", async ({ page }) => {
  await openWith(page, [
    { id: LEARNING, role: "Engineer", companyName: "Acme", appliedDate: "2026-08-02" },
    { id: PRODUCT, role: "Engineer", companyName: "Acme", appliedDate: "2026-08-01" },
  ]);

  await type(page, "engineer");
  await expect(options(page)).toHaveCount(2);
  await options(page).nth(1).click();

  await expect(page).toHaveURL(new RegExp(`/applications/${PRODUCT}$`));
});

test("says when there are more than it shows", async ({ page }) => {
  await openWith(
    page,
    Array.from({ length: 12 }, (_, index) => ({ role: `Engineer ${String(index)}` })),
  );

  await type(page, "engineer");
  await expect(options(page)).toHaveCount(8);
  await expect(page.getByText("Keep typing to narrow them down.")).toBeVisible();
});

test("goes on offering its commands when the search fails", async ({ page }) => {
  const email = await openWith(page, [{ role: "Reminder writer" }]);
  await failCalls(email, ["search"]);

  await type(page, "remind");

  await expect(page.getByText("Applications could not be searched just now.")).toBeVisible();
  await options(page).filter({ hasText: "Reminders" }).click();
  await expect(page).toHaveURL(/\/reminders$/);
});

test("does not call a failed search an empty one", async ({ page }) => {
  const email = await openWith(page, [{ role: "Learning Designer" }]);
  await failCalls(email, ["search"]);

  await type(page, "learning");

  await expect(page.getByText("Applications could not be searched just now.")).toBeVisible();
  await expect(page.getByText("Nothing matches that.")).toBeHidden();
});

test("does not say there is nothing before it has looked", async ({ page }) => {
  await openWith(page, [{ role: "Learning Designer" }]);

  // One letter, in no command there is.
  await type(page, "z");
  await expect(page.getByText("Keep typing to search your applications.")).toBeVisible();
  await expect(page.getByText("Nothing matches that.")).toBeHidden();

  await type(page, "zz");
  await expect(page.getByText("Nothing matches that.")).toBeVisible();
});

test("opens empty, however it was closed", async ({ page }) => {
  await openWith(page, [{ role: "Learning Designer" }]);
  const input = page.getByPlaceholder("Find an application, screen or campaign");

  for (const key of ["Escape", "ControlOrMeta+k"]) {
    await type(page, "learning");
    await expect(options(page)).toHaveCount(1);
    await page.keyboard.press(key);
    await expect(input).toBeHidden();

    await openPalette(page);
    await expect(input).toHaveValue("");
    await expect(options(page).first()).toContainText("Add application");
    await expect(options(page).filter({ hasText: "Learning Designer" })).toHaveCount(0);
  }
});

import { expect, test } from "@playwright/test";

import { anEmail, failCalls, idempotencyKeys, registerThroughTheForm } from "./support";

test.describe("the plan page", () => {
  test("unlocks Pro, and every screen knows it", async ({ page }) => {
    await registerThroughTheForm(page, anEmail());

    await page.goto("/analytics");
    await page.getByRole("link", { name: "See what Pro includes" }).first().click();
    await expect(page).toHaveURL(/\/settings\/plan$/);
    await expect(page.getByRole("main")).toContainText("unlocking it costs nothing right now");

    await page.getByRole("button", { name: "Unlock Pro" }).click();

    await expect(page.getByText(/^Unlocked for good on /)).toBeVisible();
    await expect(page.getByRole("button", { name: "Unlock Pro" })).toHaveCount(0);

    await page
      .getByRole("navigation", { name: "Primary" })
      .getByRole("link", { name: "Analytics" })
      .click();
    await expect(page.getByRole("button", { name: "Set a goal" })).toBeVisible();
    await expect(page.getByRole("link", { name: "See what Pro includes" })).toHaveCount(0);
  });

  test("a declined payment says nothing was charged, and the next try is a new one", async ({
    page,
  }) => {
    const email = anEmail();
    await registerThroughTheForm(page, email);
    await page.goto("/settings/plan");
    await failCalls(email, ["purchase"]);

    await page.getByRole("button", { name: "Unlock Pro" }).click();
    await expect(page.getByRole("main").getByRole("alert")).toContainText("nothing was charged");

    await page.getByRole("button", { name: "Unlock Pro" }).click();
    await expect(page.getByText(/^Unlocked for good on /)).toBeVisible();

    const keys = await idempotencyKeys(email);
    expect(keys).toHaveLength(2);
    expect(keys[0]).not.toBe(keys[1]);
  });
});

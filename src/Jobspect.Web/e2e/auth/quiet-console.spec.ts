import { expect, test } from "@playwright/test";

import { anEmail, registerThroughTheForm, seedApplications } from "./support";

// Something in the console on every load is how a real fault goes unread there.

test("opening a screen says nothing in the console", async ({ page }) => {
  const email = anEmail();
  await registerThroughTheForm(page, email);
  await seedApplications(email, [{ role: "Analyst", companyName: "Acme" }]);

  const said: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") said.push(`${new URL(page.url()).pathname}: ${message.text()}`);
  });
  page.on("pageerror", (error) => said.push(String(error)));

  for (const path of ["/applications", "/board", "/analytics", "/reminders", "/settings"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await page.waitForLoadState("networkidle");
  }

  expect(said).toEqual([]);
});

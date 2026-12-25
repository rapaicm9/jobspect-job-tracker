import { readFile } from "node:fs/promises";

import { expect, test, type Page } from "@playwright/test";

import { expectTheme } from "../theme";

import {
  anEmail,
  failCalls,
  registerThroughTheForm,
  seedApplications,
  seedPlan,
  sessionCookie,
  signInThroughTheForm,
} from "./support";

async function openSettings(page: Page, tier: "Free" | "Pro" = "Free"): Promise<string> {
  const email = anEmail();
  await registerThroughTheForm(page, email);
  await seedPlan(email, tier);
  await page.goto("/settings");
  return email;
}

test.describe("the timezone", () => {
  test("shows the time there, saves, and is still set after a reload", async ({ page }) => {
    await openSettings(page);
    const zone = page.getByLabel("Timezone");

    await zone.fill("Asia/Tok");
    await expect(page.getByText("Choose a timezone from the list.")).toBeVisible();

    await zone.fill("Asia/Tokyo");
    await expect(page.getByText(/^It is \w+ \d\d:\d\d there now\.$/)).toBeVisible();
    await page.getByRole("button", { name: "Save timezone" }).click();

    await expect(page.getByText("Timezone saved.")).toBeVisible();
    await page.reload();
    await expect(zone).toHaveValue("Asia/Tokyo");
  });

  test("puts the API's refusal on the field", async ({ page }) => {
    await openSettings(page);

    await page.getByLabel("Timezone").fill("Nowhere/Special");
    await page.getByRole("button", { name: "Save timezone" }).click();

    await expect(page.getByLabel("Timezone")).toHaveAccessibleDescription(/valid IANA id/);
  });

  test("offers the zone this device is in", async ({ browser }) => {
    const context = await browser.newContext({ timezoneId: "Europe/Belgrade" });
    const page = await context.newPage();
    await openSettings(page);

    await page.getByRole("button", { name: "Use this device's timezone, Europe/Belgrade" }).click();

    await expect(page.getByLabel("Timezone")).toHaveValue("Europe/Belgrade");
    await context.close();
  });
});

test("the theme changes at once and stays changed", async ({ page }) => {
  await openSettings(page);
  await expectTheme(page, "dark");

  await page.getByRole("button", { name: "Light", exact: true }).click();
  await expect(page.locator("html")).toHaveClass(/\blight\b/);
  await expect(page.getByRole("button", { name: "Light", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );

  await page.goto("/board");
  await expectTheme(page, "light");
});

test.describe("the export", () => {
  test("downloads the account's file on Pro", async ({ page }) => {
    const email = await openSettings(page, "Pro");
    await seedApplications(email, [{ stage: "Applied", role: "Frontend Engineer" }]);

    const started = page.waitForEvent("download");
    await page.getByRole("link", { name: "Download export" }).click();
    const download = await started;

    expect(download.suggestedFilename()).toMatch(/^jobspect-export-\d{4}-\d\d-\d\d\.json$/);
    expect(await readFile(await download.path(), "utf8")).toContain("Frontend Engineer");
  });

  test("comes back to the page when it fails, rather than saving a broken file", async ({
    page,
  }) => {
    const email = await openSettings(page, "Pro");
    await failCalls(email, ["export"]);

    await page.getByRole("link", { name: "Download export" }).click();

    await expect(page.getByText(/could not be exported/)).toBeVisible();
  });

  test("is refused by the server on Free, and names what was missing", async ({ page }) => {
    await openSettings(page);
    await expect(page.getByRole("link", { name: "Download export" })).toHaveCount(0);

    await page.goto("/settings/export");

    await expect(page).toHaveURL(/\/settings\?export=locked$/);
    await expect(page.getByText("Exporting your data is part of Pro.")).toBeVisible();
  });
});

test.describe("deleting the account", () => {
  test("needs the right email, then ends the session for good", async ({ page, context }) => {
    const email = await openSettings(page);

    await page.getByRole("button", { name: "Delete account" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Type your email to confirm").fill("someone@else.test");
    await dialog.getByRole("button", { name: "Delete everything" }).click();
    await expect(dialog).toContainText("That is not the email on this account.");

    await dialog.getByLabel("Type your email to confirm").fill(email.toUpperCase());
    await dialog.getByRole("button", { name: "Delete everything" }).click();

    await expect(page).toHaveURL(/\/login\?reason=deleted$/);
    await expect(page.getByText(/has been deleted/)).toBeVisible();
    expect(await sessionCookie(context)).toBeUndefined();

    await signInThroughTheForm(page, email);
    await expect(page.getByLabel("Email")).toBeVisible();
    await expect(page).toHaveURL(/\/login/);
  });

  test("says nothing changed when it fails, and leaves the session alone", async ({ page }) => {
    const email = await openSettings(page);
    await failCalls(email, ["delete-account"]);

    await page.getByRole("button", { name: "Delete account" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Type your email to confirm").fill(email);
    await dialog.getByRole("button", { name: "Delete everything" }).click();

    await expect(dialog).toContainText("Nothing was changed");
    await page.goto("/board");
    await expect(page.getByRole("heading", { level: 1, name: "Board" })).toBeVisible();
  });
});

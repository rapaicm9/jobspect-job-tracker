import { readFile } from "node:fs/promises";

import { expect, test, type Page } from "@playwright/test";

import { expectTheme } from "../theme";

import {
  anEmail,
  failCalls,
  registerThroughTheForm,
  seedAccount,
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
  test("follows from the country, saves, and is still set after a reload", async ({ page }) => {
    await openSettings(page);
    const country = page.getByLabel("Country");
    await expect(country).toHaveValue("UTC");

    await country.selectOption({ label: "Serbia" });
    await expect(page.getByLabel("Timezone")).toHaveCount(0);
    await expect(page.getByText(/^Belgrade time\. It is \w+ \d\d:\d\d there now\.$/)).toBeVisible();
    await page.getByRole("button", { name: "Save timezone" }).click();

    await expect(page.getByText("Timezone saved.")).toBeVisible();
    await page.reload();
    await expect(country).toHaveValue("RS");
  });

  test("asks which one only where a country has several", async ({ page }) => {
    await openSettings(page);

    await page.getByLabel("Country").selectOption({ label: "United States" });
    await page.getByRole("button", { name: "Save timezone" }).click();
    const zone = page.getByLabel("Timezone");
    await expect(zone).toHaveAccessibleDescription(/^Choose a timezone\./);

    await zone.selectOption("America/New_York");
    await page.getByRole("button", { name: "Save timezone" }).click();
    await expect(page.getByText("Timezone saved.")).toBeVisible();

    await page.reload();
    await expect(page.getByLabel("Country")).toHaveValue("US");
    await expect(zone).toHaveValue("America/New_York");
  });

  test("takes the zone this device is in, in one click", async ({ browser }) => {
    const context = await browser.newContext({ timezoneId: "Europe/Belgrade" });
    const page = await context.newPage();
    // Seeded, because registering here would already have put it in Belgrade.
    const email = anEmail();
    await seedAccount(email, "Etc/UTC");
    await signInThroughTheForm(page, email);
    await expect(page).toHaveURL(/\/applications$/);
    await page.goto("/settings");

    const device = page.getByRole("button", { name: "Use this device's timezone, Belgrade" });
    await device.click();

    await expect(page.getByText("Timezone saved.")).toBeVisible();
    await expect(page.getByLabel("Country")).toHaveValue("RS");
    await expect(device).toHaveCount(0);
    await context.close();
  });

  test("names a zone that belongs to no country, and leaves the country open", async ({ page }) => {
    const email = anEmail();
    await seedAccount(email, "Etc/GMT-3");
    await signInThroughTheForm(page, email);
    await expect(page).toHaveURL(/\/applications$/);
    await page.goto("/settings");

    await expect(page.getByLabel("Country")).toHaveValue("");
    await expect(page.getByText(/^GMT-3 time/)).toBeVisible();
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

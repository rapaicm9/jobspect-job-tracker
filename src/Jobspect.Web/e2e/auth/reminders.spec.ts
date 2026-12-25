import { expect, test, type Page } from "@playwright/test";

import {
  anEmail,
  failCalls,
  registerThroughTheForm,
  seedApplications,
  seedReminders,
} from "./support";

const APPLICATION = "77777777-7777-4777-8777-777777777777";

const INTERVIEW = {
  kind: "InterviewHourBefore",
  dueAt: "2026-08-12T08:30:00Z",
  subjectAt: "2026-08-12T09:30:00Z",
  applicationId: APPLICATION,
};
const DEADLINE = {
  kind: "ApplicationDeadlineMorningOf",
  dueAt: "2026-08-10T11:00:00Z",
  subjectDate: "2026-08-10",
  applicationId: APPLICATION,
};

async function openFeed(page: Page, reminders: Record<string, unknown>[]): Promise<string> {
  const email = anEmail();
  await registerThroughTheForm(page, email);
  await seedApplications(email, [
    { id: APPLICATION, role: "Frontend Engineer", companyName: "Acme" },
  ]);
  await seedReminders(email, reminders);
  await page.goto("/reminders");
  return email;
}

test("groups by day, newest first, and says which application each is about", async ({ page }) => {
  await openFeed(page, [DEADLINE, { ...INTERVIEW, dismissed: true }]);
  const main = page.getByRole("main");

  await expect(main.getByRole("heading", { level: 2 })).toHaveText(["12 Aug 2026", "10 Aug 2026"]);

  const first = main.getByRole("listitem").first();
  await expect(first).toContainText("Interview on 12 Aug 2026, 09:30");
  await expect(first).toContainText("08:30");
  await expect(first).toContainText("Dismissed");
  await expect(first.getByRole("button")).toHaveCount(0);

  await first.getByRole("link", { name: "Frontend Engineer at Acme" }).click();
  await expect(page).toHaveURL(new RegExp(`/applications/${APPLICATION}$`));
});

test("dismisses in place, keeps the keyboard's place, and it stays dismissed", async ({ page }) => {
  await openFeed(page, [DEADLINE]);
  const button = page.getByRole("main").getByRole("button", { name: /^Dismiss/ });

  await button.focus();
  await page.keyboard.press("Enter");

  await expect(button).toHaveText(/^Dismissed/);
  await expect(button).toBeFocused();

  await expect(async () => {
    await page.reload();
    await expect(page.getByRole("main").getByRole("listitem")).toContainText("Dismissed");
    await expect(button).toHaveCount(0);
  }).toPass();
});

test("puts a reminder back when the dismissal is refused", async ({ page }) => {
  const email = await openFeed(page, [DEADLINE]);
  await failCalls(email, ["dismiss"]);
  const button = page.getByRole("main").getByRole("button", { name: /^Dismiss/ });

  await button.click();

  await expect(page.getByRole("main").getByRole("alert")).toContainText("was not dismissed");
  await expect(button).toHaveText(/^Dismiss /);
});

test("loads earlier reminders on request", async ({ page }) => {
  await openFeed(
    page,
    Array.from({ length: 30 }, () => DEADLINE),
  );
  const items = page.getByRole("main").getByRole("listitem");
  await expect(items).toHaveCount(25);

  await page.getByRole("button", { name: "Load earlier reminders" }).click();

  await expect(items).toHaveCount(30);
  await expect(page.getByRole("button", { name: "Load earlier reminders" })).toHaveCount(0);
});

test("still shows the feed when the applications cannot be named", async ({ page }) => {
  const email = await openFeed(page, [DEADLINE]);
  await failCalls(email, ["reminder-subjects"]);
  await page.reload();

  const item = page.getByRole("main").getByRole("listitem");
  await expect(item).toContainText("Application deadline on 10 Aug 2026");
  await expect(item.getByRole("link", { name: "View application" })).toBeVisible();
});

test("tells an empty feed from one that could not be read", async ({ page }) => {
  const email = await openFeed(page, []);
  await expect(page.getByText("No reminders yet")).toBeVisible();

  await failCalls(email, ["reminders"]);
  await page.reload();
  await expect(page.getByText("Your reminders could not be loaded.")).toBeVisible();
});

test.describe("the unread badge", () => {
  function reminders(page: Page) {
    return page.getByRole("navigation", { name: "Primary" }).getByRole("link", {
      name: /^Reminders/,
    });
  }

  test("counts what has not been dismissed, on every screen", async ({ page }) => {
    await openFeed(page, [DEADLINE, INTERVIEW, { ...DEADLINE, dismissed: true }]);
    await expect(reminders(page)).toHaveAccessibleName("Reminders 2 unread");

    await page
      .getByRole("main")
      .getByRole("button", { name: /^Dismiss / })
      .first()
      .click();
    await expect(reminders(page)).toHaveAccessibleName("Reminders 1 unread");

    await page.goto("/board");
    await expect(reminders(page)).toHaveAccessibleName("Reminders 1 unread");

    await page.goto("/reminders");
    await page
      .getByRole("main")
      .getByRole("button", { name: /^Dismiss / })
      .click();
    await expect(reminders(page)).toHaveAccessibleName("Reminders");
  });

  test("asks once a minute, and keeps the last count when it cannot", async ({ page }) => {
    await page.clock.install();
    const email = await openFeed(page, [DEADLINE]);
    await expect(reminders(page)).toHaveAccessibleName("Reminders 1 unread");

    await seedReminders(email, [DEADLINE, INTERVIEW]);
    await page.clock.runFor(61_000);
    await expect(reminders(page)).toHaveAccessibleName("Reminders 2 unread");

    await page.route("**/reminders/unread-count", (route) => route.abort());
    const refused = page.waitForEvent("requestfailed");
    await page.clock.runFor(61_000);
    await refused;
    await expect(reminders(page)).toHaveAccessibleName("Reminders 2 unread");
  });
});

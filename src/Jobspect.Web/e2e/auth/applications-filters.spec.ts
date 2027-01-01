import { expect, test, type Locator, type Page } from "@playwright/test";

import {
  anEmail,
  applicationRequestCount,
  chooseShow,
  laneFilter,
  moveAnnouncement,
  openRowMenu,
  registerThroughTheForm,
  seedApplications,
  seedCustomFields,
  seedPlan,
  setOutage,
  showChoice,
} from "./support";

// Knowing what the list is narrowed to, undoing it, and finding the way back to it.

const TEAM = "11111111-1111-4111-8111-111111111111";
const INTEREST = "22222222-2222-4222-8222-222222222222";

/** For a round trip through an action or a whole render, on a machine with little to spare. */
const PATIENTLY = { timeout: 15_000 };

function table(page: Page): Locator {
  return page.getByRole("table", { name: "Applications" });
}

function roles(page: Page): Locator {
  return table(page).getByRole("rowheader").getByRole("link");
}

function search(page: Page): Locator {
  return page.getByRole("searchbox", { name: "Search by role or company" });
}

function filtersOn(page: Page): Locator {
  return page.getByRole("group", { name: "Filters that are on" });
}

/** Whichever says it is on. Retried, since a click before it has hydrated is lost. */
async function openPanel(page: Page, name: "Filter" | "View"): Promise<Locator> {
  const panel = page.getByRole("dialog", { name });

  await expect(async () => {
    await page.getByRole("button", { name: new RegExp(`^${name}`) }).click();
    await expect(panel).toBeVisible({ timeout: 1_000 });
  }).toPass({ timeout: 15_000 });

  return panel;
}

async function signInWith(
  page: Page,
  rows: Record<string, unknown>[],
  tier: "Free" | "Pro" = "Free",
): Promise<string> {
  const email = anEmail();
  await registerThroughTheForm(page, email);
  await seedPlan(email, tier);
  await seedCustomFields(email, [
    { id: TEAM, label: "Team", type: "SingleSelect", options: ["Platform", "Product"] },
    { id: INTEREST, label: "Interest", type: "SingleSelect", options: ["Low", "Medium", "High"] },
  ]);
  await seedApplications(email, rows);
  await page.goto("/applications");
  return email;
}

const MIXED = [
  {
    role: "One",
    companyName: "Acme",
    appliedDate: "2026-08-04",
    customFields: { [TEAM]: "Platform", [INTEREST]: "Low" },
  },
  {
    role: "Two",
    companyName: "Globex",
    stage: "Rejected",
    closedFrom: "Interview",
    appliedDate: "2026-08-03",
    customFields: { [TEAM]: "Product", [INTEREST]: "High" },
  },
  {
    role: "Three",
    companyName: "Initech",
    stage: "Ghosted",
    closedFrom: "Applied",
    appliedDate: "2026-08-02",
    customFields: { [INTEREST]: "Medium" },
  },
];

function engineers(count: number): Record<string, unknown>[] {
  return Array.from({ length: count }, (_, index) => ({
    role: `Engineer ${String(index).padStart(3, "0")}`,
    companyName: "Acme",
    appliedDate: new Date(Date.UTC(2026, 7, 1) - index * 86_400_000).toISOString().slice(0, 10),
  }));
}

test.describe("what is on", () => {
  test("is named beside the controls, and taken out from there", async ({ page }) => {
    await signInWith(page, MIXED, "Pro");
    await expect(filtersOn(page)).toHaveCount(0);

    const panel = await openPanel(page, "Filter");
    await panel.getByRole("button", { name: "Rejected" }).click();
    await panel.getByLabel("Field", { exact: true }).selectOption({ label: "Team" });
    await panel.getByLabel("Team is").selectOption("Product");
    await page.keyboard.press("Escape");
    await expect(roles(page)).toHaveText(["Two"]);

    // On a keyboard, from each to the next and then to where they are picked.
    const rejected = filtersOn(page).getByRole("button", { name: "Remove Rejected" });
    const team = filtersOn(page).getByRole("button", { name: "Remove Team: Product" });
    await rejected.press("Enter");
    await expect(rejected).toHaveCount(0);
    await expect(team).toBeFocused();
    await team.press("Enter");
    await expect(filtersOn(page)).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Filter", exact: true })).toBeFocused();

    // From all of them, and so back to all of them and not to the closed ones.
    await expect(showChoice(page, "All")).toBeChecked();
    await expect(roles(page)).toHaveCount(3);
  });

  test("stays as it was asked for while an earlier change is still loading", async ({ page }) => {
    const email = await signInWith(page, MIXED, "Pro");
    const panel = await openPanel(page, "Filter");
    await setOutage(email, { mode: "slow" });
    await panel.getByRole("button", { name: "Rejected" }).click();
    await panel.getByLabel("Field", { exact: true }).selectOption({ label: "Team" });
    await panel.getByLabel("Team is").selectOption("Product");
    await page.keyboard.press("Escape");

    const team = filtersOn(page).getByRole("button", { name: "Remove Team: Product" });
    await team.evaluate((chip) => Object.assign(window, { __chip: chip }));
    await filtersOn(page).getByRole("button", { name: "Remove Rejected" }).press("Enter");

    // The very one that was there, and not another that has come back in its place.
    await expect(team).toBeFocused();
    await page.waitForTimeout(500);
    await expect(team).toBeFocused();
    expect(
      await team.evaluate((chip) => (window as unknown as { __chip: Element }).__chip === chip),
    ).toBe(true);
  });

  test("is cleared in one press, whatever it is", async ({ page }) => {
    await signInWith(page, MIXED);
    await chooseShow(page, "Closed");
    await laneFilter(page, "Interview").click();
    await search(page).fill("globex");
    await expect(roles(page)).toHaveText(["Two"]);

    await filtersOn(page).getByRole("button", { name: "Clear all" }).press("Enter");

    await expect(page).toHaveURL(/\/applications$/);
    await expect(roles(page)).toHaveCount(3);
    await expect(search(page)).toHaveValue("");
    await expect(search(page)).toBeFocused();
  });

  test("is undone by the browser's Back, and a search all at once", async ({ page }) => {
    await signInWith(page, MIXED);
    await chooseShow(page, "Closed");
    await expect(roles(page)).toHaveCount(2);
    await laneFilter(page, "Interview").click();
    await expect(roles(page)).toHaveCount(1);
    await search(page).pressSequentially("glob", { delay: 30 });
    await expect(page).toHaveURL(/query=glob/);

    await page.goBack();
    await expect(search(page)).toHaveValue("");
    await expect(page).toHaveURL(/lane=Interview/);
    await page.goBack();
    await expect(roles(page)).toHaveCount(2);
    await expect(laneFilter(page, "Interview")).toHaveAttribute("aria-pressed", "false");
    await page.goBack();
    await expect(showChoice(page, "All")).toBeChecked();
    await expect(roles(page)).toHaveCount(3);
  });

  test("is why there is nothing to show, by name", async ({ page }) => {
    await signInWith(page, MIXED);

    await laneFilter(page, "Offer").click();
    await expect(page.getByText("No applications match Offer.")).toBeVisible();
    await search(page).fill("zzzz");
    await expect(page.getByText("Nothing matches “zzzz” in Offer.")).toBeVisible();

    await page.getByRole("button", { name: "Clear search" }).click();
    await expect(page.getByText("No applications match Offer.")).toBeVisible();
    await expect(laneFilter(page, "Offer")).toHaveAttribute("aria-pressed", "true");
  });

  test("is explained when a link asks for more than the plan allows", async ({ page }) => {
    await signInWith(page, MIXED, "Free");

    await page.goto(`/applications?customFieldId=${TEAM}&customFieldValue=Platform`);

    await expect(page.getByText("This link filters by one of your own fields.")).toBeVisible();
    await expect(page.getByRole("link", { name: "See what Pro includes" })).toBeVisible();
    await expect(roles(page)).toHaveCount(3);
    await expect(filtersOn(page)).toHaveCount(0);
  });
});

test.describe("the account's own fields", () => {
  test("are said on the rows once asked for, and remembered", async ({ page }) => {
    await signInWith(page, MIXED, "Pro");
    const first = table(page).getByRole("rowheader").first();
    await expect(first).toHaveText("OneAcme");

    const panel = await openPanel(page, "View");
    await panel.getByRole("button", { name: "Team" }).click();
    await expect(first).toHaveText("OneAcme · Team: Platform");

    await page.goto("/applications");
    await expect(first).toHaveText("OneAcme · Team: Platform");

    // A move reads the row again, and it comes back without them.
    await openRowMenu(page, "One at Acme");
    await page.getByRole("menuitem", { name: "Screening" }).click();
    await expect(moveAnnouncement(page)).toContainText("moved to Screening");
    await expect(first).toHaveText("OneAcme · Team: Platform");
  });

  test("order the list as the account lists their choices, and show it", async ({ page }) => {
    await signInWith(page, MIXED, "Pro");

    const panel = await openPanel(page, "View");
    await panel.getByLabel("Sort by").selectOption({ label: "Interest" });
    await panel.getByLabel("Order").selectOption({ label: "Ascending" });
    await page.keyboard.press("Escape");

    await expect(table(page).getByRole("rowheader")).toHaveText([
      "OneAcme · Interest: Low",
      "ThreeInitech · Interest: Medium",
      "TwoGlobex · Interest: High",
    ]);
    await expect(page.getByRole("button", { name: "View · by Interest" })).toBeVisible();
  });
});

test.describe("the way back", () => {
  test("leads to the list as it was left, at the row that was opened", async ({ page }) => {
    await signInWith(page, MIXED);
    await chooseShow(page, "Closed");
    await search(page).fill("e");
    await expect(page).toHaveURL(/query=e/);
    const asked = page.url();
    await expect(roles(page)).toHaveText(["Two", "Three"]);

    await roles(page).nth(1).click();
    await page.getByRole("link", { name: "Back to applications" }).click();

    await expect.poll(() => decodeURIComponent(page.url())).toBe(decodeURIComponent(asked));
    await expect(roles(page).nth(1)).toBeFocused();

    // By a link of its own the list opens at the top, as anybody would expect.
    await page.getByRole("navigation", { name: "Primary" }).getByText("Board").click();
    await expect(page.getByRole("heading", { level: 1, name: "Board" })).toBeVisible();
    await page.getByRole("navigation", { name: "Primary" }).getByText("Applications").click();
    await expect(roles(page)).toHaveCount(3);
    await expect(page.locator("[data-row-link]:focus")).toHaveCount(0);
  });

  test("is to what was asked last, though the answer was not in yet", async ({ page }) => {
    const email = await signInWith(page, MIXED);
    await expect(roles(page)).toHaveCount(3);
    await setOutage(email, { mode: "slow" });
    await chooseShow(page, "Closed");
    await search(page).pressSequentially("e", { delay: 30 });
    await expect(page).toHaveURL(/query=e/);

    // As the first of the two arrives, which puts its own address back for a moment.
    // Watched from inside the page, because the moment is shorter than a poll.
    await page.waitForFunction(() => !location.search.includes("query="), null, PATIENTLY);
    await roles(page).filter({ hasText: "Three" }).click();
    await setOutage(email, null);
    await page.getByRole("link", { name: "Back to applications" }).click(PATIENTLY);

    await expect(search(page)).toHaveValue("e");
    await expect(showChoice(page, "Closed")).toBeChecked();
  });

  for (const way of ["the browser's Back", "the link"]) {
    test(`brings every loaded row back, by ${way}`, async ({ page }) => {
      const email = await signInWith(page, engineers(60));
      await roles(page).last().scrollIntoViewIfNeeded();
      await expect(roles(page)).toHaveCount(50);
      await page.getByRole("button", { name: "Load more" }).click();
      await expect(roles(page)).toHaveCount(60);
      await expect(page.getByText("That is all of them.")).toBeVisible();

      const opened = page.getByRole("link", { name: "Engineer 054" });
      await opened.click();
      await expect(page.getByRole("heading", { level: 1, name: "Engineer 054" })).toBeVisible();
      const before = await applicationRequestCount(email);

      if (way === "the link") {
        await page.getByRole("link", { name: "Back to applications" }).click();
      } else {
        await page.goBack();
      }

      await expect(opened).toBeFocused(PATIENTLY);
      await expect(opened).toBeInViewport();
      await expect(roles(page)).toHaveCount(60);
      // Back puts up what was already here, and has nothing to ask for.
      if (way !== "the link") expect(await applicationRequestCount(email)).toBe(before);
    });
  }

  test("is the same after deleting what was opened", async ({ page }) => {
    await signInWith(page, MIXED);
    await chooseShow(page, "Closed");
    await expect(roles(page)).toHaveText(["Two", "Three"]);
    const asked = page.url();

    await roles(page).first().click();
    await page.getByRole("button", { name: "Delete", exact: true }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Delete", exact: true }).click();

    await expect.poll(() => decodeURIComponent(page.url())).toBe(decodeURIComponent(asked));
    await expect(roles(page)).toHaveText(["Three"]);
  });
});

test("the search has a shortcut of its own, and leaves an open panel alone", async ({ page }) => {
  await signInWith(page, MIXED);
  const panel = await openPanel(page, "Filter");
  await page.keyboard.press("ControlOrMeta+/");
  await expect(search(page)).not.toBeFocused();
  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();

  await page.keyboard.press("ControlOrMeta+/");

  await expect(search(page)).toBeFocused();
});

test("what the lines mean is said until it has been read", async ({ page }) => {
  await signInWith(page, MIXED);
  const hint = page.getByText("Each line stops where the application did");
  await expect(hint).toBeVisible();

  await page.getByRole("button", { name: "Got it" }).press("Enter");
  await expect(hint).toHaveCount(0);
  await expect(roles(page).last()).toBeFocused();

  await page.reload();
  await expect(roles(page)).toHaveCount(3);
  await expect(hint).toHaveCount(0);
});

import { expect, test, type Locator, type Page } from "@playwright/test";

import {
  anEmail,
  failCalls,
  moveAnnouncement,
  openRowMenu,
  registerThroughTheForm,
  seedApplications,
  seedCustomFields,
  seedPlan,
  setOutage,
} from "./support";

// What the list does when something gets in its way: a press meant for a menu, a control
// that goes while it has focus, a read that fails, a word too long for its column.

const TEAM = "11111111-1111-4111-8111-111111111111";
const PRIORITY = "22222222-2222-4222-8222-222222222222";

/** For a round trip through an action or a whole render, on a machine with little to spare. */
const PATIENTLY = { timeout: 15_000 };

function table(page: Page): Locator {
  return page.getByRole("table", { name: "Applications" });
}

function rowOf(page: Page, role: string): Locator {
  return table(page)
    .getByRole("row")
    .filter({ has: page.getByRole("link", { name: role }) });
}

function roles(page: Page): Locator {
  return table(page).getByRole("rowheader").getByRole("link");
}

/** What a screen reader was last told about the list. */
function listStatus(page: Page): Locator {
  return page.locator("#list-status");
}

/** What took the place of the rows. */
function listProblem(page: Page): Locator {
  return page.getByRole("main").getByRole("alert").filter({ hasText: "We could not load" });
}

function search(page: Page): Locator {
  return page.getByRole("searchbox", { name: "Search by role or company" });
}

async function signInWith(page: Page, rows: Record<string, unknown>[]): Promise<string> {
  const email = anEmail();
  await registerThroughTheForm(page, email);
  await seedApplications(email, rows);
  await page.goto("/applications");
  return email;
}

function engineers(count: number): Record<string, unknown>[] {
  return Array.from({ length: count }, (_, index) => ({
    role: `Engineer ${String(index).padStart(3, "0")}`,
    companyName: "Acme",
    stage: index % 2 === 0 ? "Applied" : "Interview",
    appliedDate: `2026-08-${String((index % 28) + 1).padStart(2, "0")}`,
  }));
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

/** The middle of something, where a press on the page would land. */
async function middleOf(target: Locator): Promise<{ x: number; y: number }> {
  const { x, y, width, height } = (await target.boundingBox())!;
  return { x: x + width / 2, y: y + height / 2 };
}

for (const pointer of ["mouse", "finger"] as const) {
  test.describe(`a ${pointer} press that closes something`, () => {
    test.use({ hasTouch: pointer === "finger" });

    async function press(page: Page, target: Locator): Promise<void> {
      const { x, y } = await middleOf(target);
      if (pointer === "finger") await page.touchscreen.tap(x, y);
      else await page.mouse.click(x, y, { delay: 80 });
    }

    /** Long enough for a press that went through to have got somewhere. */
    async function staysOnTheList(page: Page): Promise<void> {
      await page.waitForTimeout(500);
      await expect(page).toHaveURL(/\/applications$/);
      await expect(table(page)).toBeVisible();
    }

    test("closes a row's menu and opens nothing", async ({ page }) => {
      await signInWith(page, engineers(6));
      const menu = await openRowMenu(page, "Engineer 005 at Acme");

      await press(page, rowOf(page, "Engineer 000"));

      await expect(menu).toBeHidden();
      await staysOnTheList(page);
    });

    for (const name of ["Filter", "View"] as const) {
      test(`closes ${name} and opens nothing`, async ({ page }) => {
        await signInWith(page, engineers(6));
        const row = rowOf(page, "Engineer 000");
        const add = page.getByRole("link", { name: "Add application" });

        for (const under of [row, add]) {
          const panel = await openPanel(page, name);
          await press(page, under);

          await expect(panel).toBeHidden();
          await staysOnTheList(page);
        }
      });
    }
  });
}

test.describe("focus", () => {
  const ROWS = [
    { role: "First", companyName: "Acme", appliedDate: "2026-08-02" },
    { role: "Second", companyName: "Acme", appliedDate: "2026-08-01" },
  ];

  function menuButton(page: Page, subject: string): Locator {
    return page.getByRole("button", { name: `Move or delete ${subject}` });
  }

  test("goes back to the row once a move has been undone, or its message sent away", async ({
    page,
  }) => {
    await signInWith(page, ROWS);

    await openRowMenu(page, "Second at Acme");
    await page.getByRole("menuitem", { name: "Interview" }).click();
    await page.getByRole("button", { name: /^Undo/ }).press("Enter");
    await expect(moveAnnouncement(page)).toContainText("is back in Applied");
    await expect(menuButton(page, "Second at Acme")).toBeFocused();

    await page.getByRole("button", { name: "Dismiss" }).press("Enter");
    await expect(menuButton(page, "Second at Acme")).toBeFocused();
  });

  test("goes back to the row when trying again has worked", async ({ page }) => {
    const email = await signInWith(page, ROWS);
    await failCalls(email, ["transition-unavailable"]);

    await openRowMenu(page, "Second at Acme");
    await page.getByRole("menuitem", { name: "Screening" }).click();
    await page.getByRole("button", { name: "Try again" }).press("Enter");

    await expect(moveAnnouncement(page)).toContainText("moved to Screening");
    await expect(menuButton(page, "Second at Acme")).toBeFocused();
  });

  test("goes to the first of the rows that were asked for", async ({ page }) => {
    const email = await signInWith(page, engineers(85));
    await roles(page).last().scrollIntoViewIfNeeded();
    await expect(roles(page)).toHaveCount(50);

    const more = page.getByRole("button", { name: "Load more" });
    await setOutage(email, { mode: "slow", times: 1 });
    await more.press("Enter");
    // Still there to be told that it is working.
    await expect(page.getByRole("button", { name: "Loading…" })).toBeFocused();

    await expect(roles(page)).toHaveCount(75, PATIENTLY);
    await expect(roles(page).nth(50)).toBeFocused();

    // And when the last of them take the button away with them.
    await more.press("Enter");
    await expect(roles(page)).toHaveCount(85, PATIENTLY);
    await expect(more).toHaveCount(0);
    await expect(roles(page).nth(75)).toBeFocused();
  });

  test("goes to the search once nothing matching has been cleared", async ({ page }) => {
    await signInWith(page, ROWS);
    await search(page).fill("nobody");
    await page.getByRole("button", { name: "Clear filters" }).press("Enter");

    await expect(roles(page)).toHaveCount(2);
    await expect(search(page)).toBeFocused();
  });

  test("stays in the filter panel whatever is taken out of it", async ({ page }) => {
    const email = anEmail();
    await registerThroughTheForm(page, email);
    await seedPlan(email, "Pro");
    await seedCustomFields(email, [
      { id: TEAM, label: "Team", type: "SingleSelect", options: ["Platform", "Product"] },
      { id: PRIORITY, label: "Priority", type: "Number" },
    ]);
    await seedApplications(email, [
      { role: "One", customFields: { [TEAM]: "Platform", [PRIORITY]: 10 } },
      { role: "Two", customFields: { [TEAM]: "Product", [PRIORITY]: 9 } },
    ]);
    await page.goto("/applications");

    const panel = await openPanel(page, "Filter");
    const field = panel.getByLabel("Field", { exact: true });

    // An answer that is picked, and then one that is typed.
    await field.selectOption({ label: "Team" });
    const team = panel.getByLabel("Team is");
    await team.focus();
    await team.selectOption("Platform");
    await expect(roles(page)).toHaveText(["One"]);
    await expect(team).toBeFocused();

    await field.selectOption({ label: "Priority" });
    const priority = panel.getByLabel("Priority is exactly");
    await priority.fill(" 9 ");
    await priority.press("Enter");
    await expect(roles(page)).toHaveText(["Two"]);
    await expect(priority).toBeFocused();
    await expect(priority).toHaveValue("9");

    await panel.getByRole("button", { name: "Clear your fields filter" }).press("Enter");
    await expect(roles(page)).toHaveCount(2);
    await expect(field).toBeFocused();

    const rejected = panel.getByRole("button", { name: "Rejected" });
    await rejected.press("Enter");
    await expect(rejected).toHaveAttribute("aria-pressed", "true");
    await panel.getByRole("button", { name: "Clear filters" }).press("Enter");
    await expect(roles(page)).toHaveCount(2);
    await expect(panel.getByRole("button", { name: "Accepted" })).toBeFocused();
  });

  test("stays on Delete when the delete is refused", async ({ page }) => {
    const email = await signInWith(page, ROWS);
    await setOutage(email, { mode: "slow", times: 1 });
    await failCalls(email, ["delete-application"]);

    await openRowMenu(page, "First at Acme");
    await page.getByRole("menuitem", { name: "Delete" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("button", { name: "Delete", exact: true }).press("Enter");
    await expect(dialog.getByRole("button", { name: "Deleting…" })).toBeFocused();

    await expect(dialog.getByRole("alert")).toContainText("Nothing was deleted", PATIENTLY);
    await expect(dialog.getByRole("button", { name: "Delete", exact: true })).toBeFocused();
  });
});

test.describe("what is said", () => {
  test("says what a filter and a search came to, and never how many", async ({ page }) => {
    await signInWith(page, engineers(6));
    await expect(roles(page)).toHaveCount(6);
    // Nothing on arrival, when the page itself is what is being read out.
    await expect(listStatus(page)).toHaveText("");

    await page.getByRole("button", { name: "Interview", exact: true }).click();
    await expect(listStatus(page)).toHaveText("List updated.");

    await search(page).fill("nobody");
    await expect(listStatus(page)).toHaveText("No applications match.");

    await page.getByRole("button", { name: "Clear filters" }).click();
    await expect(listStatus(page)).toHaveText("List updated.");
  });

  test("says that an application was deleted, with the region in reach at the time", async ({
    page,
  }) => {
    await signInWith(page, [
      { role: "First", companyName: "Acme", appliedDate: "2026-08-02" },
      { role: "Second", companyName: "Acme", appliedDate: "2026-08-01" },
    ]);
    await openRowMenu(page, "First at Acme");
    await page.getByRole("menuitem", { name: "Delete" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();

    // The dialog hides the page behind it. A region hidden when its words arrive has
    // said them to nobody.
    expect(
      await moveAnnouncement(page).evaluate((region) => region.closest("[aria-hidden='true']")),
    ).toBeNull();

    await dialog.getByRole("button", { name: "Delete", exact: true }).click();
    await expect(moveAnnouncement(page)).toHaveText("First at Acme was deleted.");
    await expect(page.getByRole("button", { name: /^Undo/ })).toHaveCount(0);
    await expect(dialog).toBeHidden();

    await page.getByRole("button", { name: "Dismiss" }).press("Enter");
    await expect(page.getByRole("link", { name: "Second" })).toBeFocused();
  });

  test("says that the list is loading", async ({ page }) => {
    const email = await signInWith(page, engineers(2));
    await page.goto("/settings");
    await page.waitForLoadState("networkidle");
    await setOutage(email, { mode: "slow" });

    await page.getByRole("navigation", { name: "Primary" }).getByText("Applications").click();

    await expect(
      page.getByRole("main").getByRole("status").filter({ hasText: "Loading applications" }),
    ).toBeAttached({ timeout: 2_000 });
  });
});

test.describe("a read that fails", () => {
  test("says so at the end of the list, and is asked for again from there", async ({ page }) => {
    const email = await signInWith(page, engineers(60));
    await expect(roles(page)).toHaveCount(25);
    await setOutage(email, { mode: "down" });

    await roles(page).last().scrollIntoViewIfNeeded();

    const said = page.getByText("The next applications could not be loaded.");
    const retry = page.getByRole("button", { name: "Try again" });
    await expect(said).toBeVisible();
    await expect(roles(page)).toHaveCount(25);

    await setOutage(email, { mode: "rate-limited", retryAfterSeconds: 30 });
    await retry.press("Enter");
    await expect(
      page.getByText("Too many requests just now. Try again in 30 seconds."),
    ).toBeVisible(PATIENTLY);
    await expect(retry).toBeFocused();

    await setOutage(email, null);
    await retry.press("Enter");
    await expect(roles(page)).toHaveCount(50);
    await expect(said).toBeHidden();
    await expect(roles(page).nth(25)).toBeFocused();
  });

  test("says so without a connection, and not by doing nothing", async ({ page, context }) => {
    await signInWith(page, engineers(60));
    await roles(page).last().scrollIntoViewIfNeeded();
    await expect(roles(page)).toHaveCount(50);

    await context.setOffline(true);
    await page.getByRole("button", { name: "Load more" }).click();
    await expect(page.getByText("The next applications could not be loaded.")).toBeVisible();

    // A move and a delete made then keep the list too.
    await openRowMenu(page, "Engineer 027 at Acme");
    await page.getByRole("menuitem", { name: "Offer" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "was not moved" })).toBeVisible();

    await openRowMenu(page, "Engineer 027 at Acme");
    await page.getByRole("menuitem", { name: "Delete" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("button", { name: "Delete", exact: true }).click();
    await expect(dialog.getByRole("alert")).toContainText("could not be reached");
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(roles(page)).toHaveCount(50);
  });

  test("a filter that fails costs the rows and nothing else", async ({ page }) => {
    const soon = new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10);
    const email = await signInWith(page, [
      ...engineers(4),
      { role: "Decide", companyName: "Monzo", stage: "Offer", offerDecisionDeadline: soon },
    ]);
    // Only the searched read, so that what is next can still be read.
    await failCalls(email, ["search"]);

    await search(page).fill("engineer");

    await expect(listProblem(page)).toBeVisible();
    await expect(page.getByText(/No applications match/)).toHaveCount(0);
    await expect(page.getByRole("heading", { level: 1, name: "Applications" })).toBeVisible();
    await expect(page.getByRole("region", { name: "Next for you" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Interview", exact: true })).toBeVisible();
    await expect(search(page)).toHaveValue("engineer");

    await listProblem(page).getByRole("button", { name: "Try again" }).press("Enter");
    await expect(roles(page)).toHaveCount(4, PATIENTLY);
    await expect(listProblem(page)).toHaveCount(0);
    await expect(roles(page).first()).toBeFocused();
  });

  test("with everything down, a filter keeps the page and the way back", async ({ page }) => {
    const email = await signInWith(page, engineers(4));
    await setOutage(email, { mode: "down" });

    await page.getByRole("button", { name: "Interview", exact: true }).click();

    await expect(listProblem(page)).toBeVisible();
    await expect(page.getByRole("heading", { level: 1, name: "Applications" })).toBeVisible();
    // One thing is wrong, and it is said once.
    await expect(page.getByRole("button", { name: "Try again" })).toHaveCount(1);

    await setOutage(email, null);
    await page.getByRole("button", { name: "All", exact: true }).click();
    await page.getByRole("button", { name: "Interview", exact: true }).click();
    await expect(listProblem(page)).toHaveCount(0, PATIENTLY);
    await expect(roles(page)).toHaveCount(4, PATIENTLY);
  });

  test("says how long to wait when too much has been asked for", async ({ page }) => {
    const email = await signInWith(page, engineers(4));
    await setOutage(email, { mode: "rate-limited", retryAfterSeconds: 30 });
    await page.reload();

    await expect(listProblem(page)).toContainText(
      "Too many requests just now. Try again in 30 seconds.",
    );
    await expect(listProblem(page)).not.toContainText("usually works");
  });

  test("a filter the API will not take is not also one that matches nothing", async ({ page }) => {
    const email = anEmail();
    await registerThroughTheForm(page, email);
    await seedPlan(email, "Pro");
    await seedCustomFields(email, [{ id: PRIORITY, label: "Priority", type: "Number" }]);
    await seedApplications(email, engineers(2));
    await page.goto(`/applications?customFieldId=${PRIORITY}&customFieldValue=high`);

    await expect(
      page.getByRole("main").getByRole("alert").filter({ hasText: "must be a number" }),
    ).toBeVisible();
    await expect(page.getByText(/No applications match/)).toHaveCount(0);
  });
});

test.describe("a word longer than its column", () => {
  const WORD = "Donaudampfschifffahrtselektrizitaetenhauptbetriebswerkbauunterbeamten";
  const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);

  for (const width of [320, 390, 768, 1024, 1440]) {
    test(`breaks at ${String(width)}px, and is clear of everything beside it`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await signInWith(page, [
        {
          role: WORD,
          companyName: WORD,
          stage: "Offer",
          offerDecisionDeadline: tomorrow,
          appliedDate: "2026-08-02",
        },
        {
          role: "Softwareentwicklungsingenieurin",
          companyName: "Rechtsanwaltsfachangestellte",
          applicationDeadline: tomorrow,
          appliedDate: "2026-08-01",
        },
      ]);
      const fits = () =>
        page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        );
      expect(await fits(), "the page").toBe(0);

      for (const row of await table(page).getByRole("row").all()) {
        const date = row.getByRole("cell").nth(1);
        if ((await date.count()) === 0) continue;

        const words = row.getByRole("rowheader").locator("a, p");
        for (const each of await words.all()) {
          // By the text and not the box it is in, which stays its own width.
          const right = await each.evaluate((element) => {
            const range = document.createRange();
            range.selectNodeContents(element);
            return range.getBoundingClientRect().right;
          });
          expect(right).toBeLessThanOrEqual((await date.boundingBox())!.x);
        }
      }

      // The message and the question name it as well.
      await openRowMenu(page, `${WORD} at ${WORD}`);
      await page.getByRole("menuitem", { name: "Interview" }).click();
      await expect(moveAnnouncement(page)).toContainText("moved to Interview");
      expect(await fits(), "the message").toBe(0);
      const undo = (await page.getByRole("button", { name: /^Undo/ }).boundingBox())!;
      expect(undo.x + undo.width).toBeLessThanOrEqual(width);

      await openRowMenu(page, `${WORD} at ${WORD}`);
      await page.getByRole("menuitem", { name: "Delete" }).click();
      const dialog = page.getByRole("dialog");
      await expect(dialog).toBeVisible();
      const spills = await dialog.evaluate((element) => element.scrollWidth - element.clientWidth);
      expect(spills, "the question").toBe(0);
    });
  }
});

import { AxeBuilder } from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";

import {
  anEmail,
  chooseShow,
  failCalls,
  idempotencyKeys,
  laneFilter,
  moveAnnouncement,
  openRowMenu,
  registerThroughTheForm,
  seedApplications,
} from "./support";

// Closing out several applications at once, and putting them back.

const ROWS = [
  { role: "Analyst", companyName: "Acme", stage: "Applied", appliedDate: "2026-08-06" },
  { role: "Designer", companyName: "Acme", stage: "Screening", appliedDate: "2026-08-05" },
  { role: "Engineer", companyName: "Acme", stage: "Interview", appliedDate: "2026-08-04" },
  { role: "Producer", companyName: "Acme", stage: "Offer", appliedDate: "2026-08-03" },
  { role: "Writer", companyName: "Acme", stage: "Applied", appliedDate: "2026-08-02" },
  {
    role: "Editor",
    companyName: "Acme",
    stage: "Rejected",
    closedFrom: "Applied",
    appliedDate: "2026-08-01",
  },
];

const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };

function table(page: Page): Locator {
  return page.getByRole("table", { name: "Applications" });
}

function row(page: Page, role: string): Locator {
  return table(page).getByRole("row").filter({ hasText: role });
}

function box(page: Page, role: string): Locator {
  return table(page).getByRole("checkbox", { name: `${role} at Acme` });
}

function bar(page: Page): Locator {
  return page.getByRole("group", { name: "Selected applications" });
}

function selectButton(page: Page): Locator {
  return page.getByRole("button", { name: "Select", exact: true });
}

async function signIn(page: Page, rows: Record<string, unknown>[] = ROWS): Promise<string> {
  const email = anEmail();
  await registerThroughTheForm(page, email);
  await seedApplications(email, rows);
  await page.goto("/applications");
  await expect(table(page).getByRole("rowheader").first()).toBeVisible();
  return email;
}

async function closeOutAs(page: Page, outcome: string): Promise<void> {
  await bar(page).getByRole("button", { name: "Close out as…" }).click();
  await page.getByRole("menuitem", { name: outcome }).click();
}

test("closes out what was picked in one request, and puts each back where it was", async ({
  page,
}) => {
  const email = await signIn(page);
  await selectButton(page).click();
  await expect(bar(page)).toContainText("None selected");

  // Anywhere on the row, which otherwise opens it.
  const edge = (await row(page, "Analyst").boundingBox())!;
  await page.mouse.click(edge.x + edge.width - 60, edge.y + edge.height / 2);
  await expect(box(page, "Analyst")).toBeChecked();
  await box(page, "Designer").click();
  await box(page, "Engineer").click();
  await expect(page).toHaveURL(/\/applications$/);
  await expect(bar(page)).toContainText("3 selected");

  await closeOutAs(page, "Ghosted");

  await expect(moveAnnouncement(page)).toContainText("3 applications closed out as Ghosted.");
  await expect(bar(page)).toBeHidden();
  for (const role of ["Analyst", "Designer", "Engineer"]) {
    await expect(row(page, role)).toContainText("Ghosted");
  }
  await expect(row(page, "Writer")).toContainText("Applied");
  expect(await idempotencyKeys(email)).toHaveLength(1);

  await page.getByRole("button", { name: /^Undo/ }).click();

  await expect(moveAnnouncement(page)).toContainText(
    "3 applications are back where they were. Their reminders stay off until you change one of their dates.",
  );
  await expect(row(page, "Analyst")).toContainText("Applied");
  await expect(row(page, "Designer")).toContainText("Screening");
  await expect(row(page, "Engineer")).toContainText("Interview");
  expect(await idempotencyKeys(email)).toHaveLength(2);

  // And so it is for whoever reads it again.
  await page.reload();
  await expect(row(page, "Engineer")).toContainText("Interview");
  await expect(table(page).getByText("Ghosted")).toHaveCount(0);
});

test("picks a range, or everything that is open, and nothing that is closed", async ({ page }) => {
  await signIn(page);
  await selectButton(page).click();
  await expect(row(page, "Editor").getByRole("checkbox")).toHaveCount(0);

  const every = table(page).getByRole("checkbox", { name: "Select every open application shown" });
  await box(page, "Designer").click();
  await expect(every).toHaveAttribute("aria-checked", "mixed");
  await box(page, "Writer").click({ modifiers: ["Shift"] });
  await expect(bar(page)).toContainText("4 selected");
  expect(await page.evaluate(() => getSelection()?.toString())).toBe("");

  await every.click();
  await expect(bar(page)).toContainText("5 selected");
  await every.click();
  await expect(bar(page)).toContainText("None selected");

  // With nothing picked there is nothing to close out.
  await bar(page).getByRole("button", { name: "Close out as…" }).click({ force: true });
  await expect(page.getByRole("menu")).toBeHidden();
});

test("forgets what was picked when the list becomes another one", async ({ page }) => {
  await signIn(page);
  await selectButton(page).click();
  await box(page, "Designer").click();
  await box(page, "Engineer").click();

  await laneFilter(page, "Screening").click();
  await expect(table(page).getByRole("rowheader")).toHaveCount(1);
  await expect(bar(page)).toContainText("None selected");
  await expect(box(page, "Designer")).not.toBeChecked();

  await chooseShow(page, "Closed");
  await laneFilter(page, "Screening").click();
  await expect(row(page, "Editor")).toBeVisible();
  await expect(table(page).getByRole("checkbox", { name: /^Select every/ })).toBeDisabled();
});

test("works from the keyboard from beginning to end", async ({ page }) => {
  await signIn(page);
  await selectButton(page).focus();
  await page.keyboard.press("Enter");
  await expect(bar(page)).toBeVisible();

  await box(page, "Analyst").focus();
  await expect(page.getByText("Up, Down, or Space to select")).toBeVisible();
  await page.keyboard.press("Space");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await expect(box(page, "Engineer")).toBeFocused();
  await page.keyboard.press("Shift+Space");
  await expect(bar(page)).toContainText("3 selected");

  // Past the closed one, which there is nothing to do to.
  await page.keyboard.press("End");
  await expect(box(page, "Writer")).toBeFocused();

  await bar(page).getByRole("button", { name: "Close out as…" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("menuitem", { name: "Rejected" })).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");

  await expect(moveAnnouncement(page)).toContainText("3 applications closed out as Withdrawn.");
  await expect(page.getByRole("link", { name: "Analyst at Acme" })).toBeFocused();
});

test("is called off by Cancel and by Escape, which closes a menu first", async ({ page }) => {
  await signIn(page);
  await selectButton(page).click();
  await box(page, "Designer").click();

  await bar(page).getByRole("button", { name: "Close out as…" }).click();
  await expect(page.getByRole("menu")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toBeHidden();
  await expect(bar(page)).toContainText("1 selected");

  await box(page, "Designer").focus();
  await page.keyboard.press("Escape");
  await expect(bar(page)).toBeHidden();
  await expect(page.getByRole("link", { name: "Designer at Acme" })).toBeFocused();

  // What was picked before is not picked any more.
  await selectButton(page).click();
  await expect(bar(page)).toContainText("None selected");
  await bar(page).getByRole("button", { name: "Cancel" }).click();
  await expect(bar(page)).toBeHidden();
  await expect(selectButton(page)).toBeFocused();
  await expect(selectButton(page)).toHaveAttribute("aria-pressed", "false");
});

test("closes the rest when one has gone, and says which it was", async ({ page, context }) => {
  await signIn(page);
  await selectButton(page).click();
  for (const role of ["Analyst", "Designer", "Engineer"]) await box(page, role).click();

  const other = await context.newPage();
  await other.goto("/applications");
  await openRowMenu(other, "Designer at Acme");
  await other.getByRole("menuitem", { name: "Delete" }).click();
  await other.getByRole("dialog").getByRole("button", { name: "Delete", exact: true }).click();
  await expect(moveAnnouncement(other)).toContainText("Designer at Acme was deleted.");
  await openRowMenu(other, "Engineer at Acme");
  await other.getByRole("menuitem", { name: "Ghosted" }).click();
  await expect(moveAnnouncement(other)).toContainText("closed out as Ghosted");
  await other.close();

  await closeOutAs(page, "Ghosted");

  await expect(moveAnnouncement(page)).toContainText(
    "Analyst at Acme closed out as Ghosted. Engineer at Acme was already Ghosted. Designer at Acme was not: it no longer exists.",
  );
  await expect(row(page, "Designer")).toHaveCount(0);
  await expect(row(page, "Engineer")).toContainText("Ghosted");

  // Only what was done here is undone.
  await page.getByRole("button", { name: /^Undo/ }).click();
  await expect(moveAnnouncement(page)).toContainText("Analyst at Acme is back in Applied.");
  await expect(row(page, "Engineer")).toContainText("Ghosted");
});

test("a refusal can be read on the smallest phone", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  const email = await signIn(page);
  await selectButton(page).click();
  await box(page, "Analyst").click();
  await box(page, "Designer").click();
  await failCalls(email, ["transition-unavailable"]);
  await closeOutAs(page, "Rejected");

  // Three lines of it and not eight, over its buttons and not beside them.
  const said = (await page.getByRole("alert").filter({ hasText: "not closed out" }).boundingBox())!;
  const again = (await page.getByRole("button", { name: "Try again" }).boundingBox())!;
  expect(said.width).toBeGreaterThan(200);
  expect(again.y).toBeGreaterThanOrEqual(said.y + said.height);
  expect(again.y + again.height).toBeLessThanOrEqual((await bar(page).boundingBox())!.y);
});

test("keeps what was picked through an outage, and asks again with the same key", async ({
  page,
}) => {
  const email = await signIn(page);
  await selectButton(page).click();
  await box(page, "Analyst").click();
  await box(page, "Writer").click();
  await failCalls(email, ["transition-unavailable"]);

  await closeOutAs(page, "Rejected");

  const refusal = page.getByRole("alert").filter({ hasText: "were not closed out" });
  await expect(refusal).toContainText(
    "2 applications were not closed out. Jobspect could not save the change just now.",
  );
  await expect(bar(page)).toContainText("2 selected");
  const said = (await refusal.boundingBox())!;
  expect(said.y + said.height).toBeLessThanOrEqual((await bar(page).boundingBox())!.y);

  await page.getByRole("button", { name: "Try again" }).click();

  await expect(moveAnnouncement(page)).toContainText("2 applications closed out as Rejected.");
  await expect(bar(page)).toBeHidden();
  const keys = await idempotencyKeys(email);
  expect(keys).toHaveLength(2);
  expect(new Set(keys).size).toBe(1);
});

test("undoes it in whichever list is on the screen by then", async ({ page }) => {
  await signIn(page);
  await selectButton(page).click();
  await box(page, "Analyst").click();
  await box(page, "Designer").click();
  await closeOutAs(page, "Ghosted");
  await expect(moveAnnouncement(page)).toContainText("2 applications closed out");

  await chooseShow(page, "Closed");
  await expect(table(page).getByRole("rowheader")).toHaveCount(3);
  await page.getByRole("button", { name: /^Undo/ }).click();

  await expect(moveAnnouncement(page)).toContainText("2 applications are back where they were.");
  await expect(row(page, "Editor")).toContainText("Rejected");
  await expect(table(page).getByText("Ghosted")).toHaveCount(0);
});

test("leaves no other list as it was before", async ({ page }) => {
  await signIn(page);
  await chooseShow(page, "Active");
  await expect(table(page).getByRole("rowheader")).toHaveCount(5);
  await chooseShow(page, "All");
  await expect(table(page).getByRole("rowheader")).toHaveCount(6);

  await openRowMenu(page, "Designer at Acme");
  await page.getByRole("menuitem", { name: "Ghosted" }).click();
  await expect(moveAnnouncement(page)).toContainText("closed out as Ghosted");

  await chooseShow(page, "Active");
  await expect(table(page).getByRole("rowheader")).toHaveCount(4);
  await expect(row(page, "Designer")).toHaveCount(0);
});

test("the tools stay on one line with it among them", async ({ page }) => {
  await signIn(page);
  for (const width of [672, 720, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    const search = (await page.getByRole("searchbox").boundingBox())!;
    const view = (await page.getByRole("button", { name: "View", exact: true }).boundingBox())!;
    expect(view.y, `${String(width)}px`).toBe(search.y);
  }
});

test("has nothing for axe to say", async ({ page }) => {
  await signIn(page);
  await selectButton(page).click();
  await box(page, "Designer").click();
  await bar(page).evaluate((element) =>
    Promise.allSettled(element.getAnimations().map((animation) => animation.finished)),
  );

  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations).toEqual([]);
});

test.describe("on a phone", () => {
  test.use(PHONE);

  for (const width of [390, 320]) {
    test(`fits ${String(width)}px, with every one of them a tap away`, async ({ page }) => {
      await page.setViewportSize({ width, height: 700 });
      await signIn(page);
      await selectButton(page).tap();

      const every = bar(page).getByRole("checkbox", {
        name: "Select every open application shown",
      });
      await every.tap();
      await expect(bar(page)).toContainText("5 selected");
      await box(page, "Producer").tap();
      await expect(bar(page)).toContainText("4 selected");

      const edge = (await bar(page).boundingBox())!;
      expect(edge.x).toBeGreaterThanOrEqual(0);
      expect(edge.x + edge.width).toBeLessThanOrEqual(width);
      for (const button of await bar(page).getByRole("button").all()) {
        const { x, width: wide, height } = (await button.boundingBox())!;
        expect(x + wide).toBeLessThanOrEqual(edge.x + edge.width);
        expect(height).toBeGreaterThanOrEqual(44);
      }
      const navigation = (await page.getByRole("navigation", { name: "Primary" }).boundingBox())!;
      expect(edge.y + edge.height).toBeLessThanOrEqual(navigation.y);

      await bar(page).getByRole("button", { name: "Close out as…" }).tap();
      await page.getByRole("menuitem", { name: "Ghosted" }).tap();
      await expect(moveAnnouncement(page)).toContainText("4 applications closed out as Ghosted.");
    });
  }

  test("holds the rows still, and leaves the last of them in reach", async ({ page }) => {
    await signIn(
      page,
      Array.from({ length: 24 }, (_, index) => ({
        // As long as they come, or nothing would ever have needed another line.
        role: `Site Reliability Engineer ${String(index)}`,
        companyName: "Acme",
        appliedDate: new Date(Date.UTC(2026, 7, 1) - index * 86_400_000).toISOString().slice(0, 10),
      })),
    );
    const shape = async () => {
      const boxes = await Promise.all(
        [1, 2, 24].map((index) => table(page).getByRole("row").nth(index).boundingBox()),
      );
      return boxes.map((each) => [each!.y, each!.height]);
    };
    for (const width of [1440, 1024, 390, 360]) {
      await page.setViewportSize({ width, height: 800 });
      const before = await shape();
      await selectButton(page).click();
      await expect(bar(page)).toBeVisible();
      expect(await shape(), `${String(width)}px`).toEqual(before);

      await page.evaluate(() => {
        window.scrollTo(0, document.documentElement.scrollHeight);
      });
      const last = (await table(page).getByRole("row").last().boundingBox())!;
      expect(last.y + last.height).toBeLessThanOrEqual((await bar(page).boundingBox())!.y);
      await bar(page).getByRole("button", { name: "Cancel" }).click();
      await page.evaluate(() => {
        window.scrollTo(0, 0);
      });
    }
  });
});

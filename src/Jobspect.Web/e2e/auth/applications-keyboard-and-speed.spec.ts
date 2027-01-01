import { expect, test, type Locator, type Page } from "@playwright/test";

import {
  anEmail,
  laneFilter,
  openRowMenu,
  registerThroughTheForm,
  seedApplications,
  setOutage,
  tracedCalls,
} from "./support";

// Getting about a long list with a keyboard, and what the list asks of the API.

function table(page: Page): Locator {
  return page.getByRole("table", { name: "Applications" });
}

function roles(page: Page): Locator {
  return table(page).getByRole("rowheader").getByRole("link");
}

function link(page: Page, number: number): Locator {
  return page.getByRole("link", { name: `Engineer ${String(number)} at Acme`, exact: true });
}

/** Newest first, and every fourth of them at interview. */
function engineers(count: number): Record<string, unknown>[] {
  return Array.from({ length: count }, (_, index) => ({
    role: `Engineer ${String(index)}`,
    companyName: "Acme",
    stage: index % 4 === 3 ? "Interview" : "Applied",
    appliedDate: new Date(Date.UTC(2026, 7, 1) - index * 86_400_000).toISOString().slice(0, 10),
  }));
}

async function signInWith(page: Page, rows: Record<string, unknown>[]): Promise<string> {
  const email = anEmail();
  await registerThroughTheForm(page, email);
  await seedApplications(email, rows);
  await page.goto("/applications");
  await expect(roles(page).first()).toBeVisible();
  return email;
}

/** The reads of single applications this account has caused, by their pages. */
async function opened(email: string): Promise<number> {
  const calls = await tracedCalls(email);
  return calls.filter(({ path }) => /\/applications\/[0-9a-f-]{36}$/.test(path)).length;
}

test.describe("with a keyboard", () => {
  test("the list is one link away, and one stop", async ({ page }) => {
    await signInWith(page, engineers(8));

    const skip = page.getByRole("link", { name: "Skip to the list" });
    await page.getByRole("link", { name: "Skip to content" }).focus();
    await page.keyboard.press("Enter");
    await page.keyboard.press("Tab");
    await expect(skip).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(link(page, 0)).toBeFocused();
    // Said where the eye is, and without moving the headings it is among.
    const heading = table(page).getByRole("columnheader").first();
    for (const [width, words] of [
      [1440, "Arrow keys go from row to row, and Right to its menu."],
      [1280, "Up, Down, or Right for its menu"],
      [1024, "Up, Down, or Right for its menu"],
    ] as const) {
      await page.setViewportSize({ width, height: 720 });
      const hint = heading.getByText(words).filter({ visible: true });
      await expect(hint).toBeVisible();
      const end = (await hint.boundingBox())!;
      const lanes = (await laneFilter(page, "Applied").boundingBox())!;
      expect(end.height, "on one line").toBeLessThan(20);
      expect(end.x + end.width).toBeLessThanOrEqual(lanes.x);
    }

    // The row, its menu, and then out of the list altogether.
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", { name: "Move or delete Engineer 0" })).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", { name: "Got it" })).toBeFocused();
  });

  test("the arrows go between rows, and across to a row's menu and back", async ({ page }) => {
    await signInWith(page, engineers(8));
    await link(page, 0).focus();

    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowDown");
    await expect(link(page, 2)).toBeFocused();
    await page.keyboard.press("ArrowUp");
    await expect(link(page, 1)).toBeFocused();

    const menu = page.getByRole("button", { name: "Move or delete Engineer 1 at Acme" });
    await page.keyboard.press("ArrowRight");
    await expect(menu).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("menu")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(menu).toBeFocused();
    await page.keyboard.press("ArrowLeft");
    await expect(link(page, 1)).toBeFocused();

    await page.keyboard.press("End");
    await expect(link(page, 7)).toBeFocused();
    await page.keyboard.press("Home");
    await expect(link(page, 0)).toBeFocused();

    // Left and come back to, it is where it was.
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Shift+Tab");
    await expect(link(page, 1)).not.toBeFocused();
    await page.keyboard.press("Tab");
    await expect(link(page, 1)).toBeFocused();
  });

  test("a row that has gone leaves the list a stop", async ({ page }) => {
    await signInWith(page, engineers(3));
    await openRowMenu(page, "Engineer 2 at Acme");
    await page.getByRole("menuitem", { name: "Delete" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Delete", exact: true }).click();

    await expect(link(page, 1)).toBeFocused();
    await expect(table(page).locator('[data-row-link][tabindex="0"]')).toHaveCount(1);
  });
});

test.describe("what it asks for", () => {
  test("nothing about an application nobody has looked like opening", async ({ page }) => {
    const email = await signInWith(page, engineers(20));
    await page.waitForLoadState("networkidle");
    expect(await opened(email)).toBe(0);

    // Past on the way to somewhere else, and then resting on one.
    const from = (await link(page, 2).boundingBox())!;
    await page.mouse.move(from.x + 4, from.y + 4);
    await page.mouse.move(from.x + 4, 2);
    await page.waitForTimeout(400);
    expect(await opened(email)).toBe(0);

    await link(page, 2).hover();
    await expect.poll(() => opened(email)).toBeGreaterThan(0);
  });

  test("nor from the board", async ({ page }) => {
    const email = await signInWith(page, engineers(20));
    await page.goto("/board");
    await expect(page.getByRole("link", { name: "Engineer 3", exact: true })).toBeVisible();
    await page.waitForLoadState("networkidle");

    expect(await opened(email)).toBe(0);
  });

  test("everything at once, so that it is as slow as one call and not as three", async ({
    page,
  }) => {
    const email = await signInWith(page, engineers(8));
    await page.waitForLoadState("networkidle");
    // Two and a half seconds for each.
    await setOutage(email, { mode: "slow" });

    const began = Date.now();
    await laneFilter(page, "Interview").click();
    await expect(roles(page)).toHaveCount(2, { timeout: 15_000 });

    expect(Date.now() - began).toBeLessThan(4_900);
  });
});

for (const { stage, left } of [
  { stage: "Interview", left: 15 },
  // Fewer than would fill the screen, which is what let the page shrink under it.
  { stage: "Offer", left: 2 },
]) {
  test(`${stage} pressed from far down stays where it was pressed`, async ({ page }) => {
    await signInWith(page, [
      ...engineers(60),
      { role: "First offer", stage: "Offer", appliedDate: "2026-01-02" },
      { role: "Second offer", stage: "Offer", appliedDate: "2026-01-01" },
    ]);
    await roles(page).last().scrollIntoViewIfNeeded();
    await expect(roles(page)).toHaveCount(50);
    await link(page, 40).scrollIntoViewIfNeeded();
    const heading = laneFilter(page, stage);
    const before = (await heading.boundingBox())!;
    expect(before.y, "the headings are pinned").toBeLessThan(20);

    await heading.click();
    await expect(roles(page)).toHaveCount(left);

    expect((await heading.boundingBox())!.y).toBe(before.y);
    await expect(roles(page).first()).toBeInViewport();
  });
}

test("open applications with nothing ahead come before closed ones", async ({ page }) => {
  await signInWith(page, [
    { role: "Closed lately", stage: "Rejected", closedFrom: "Applied", appliedDate: "2026-08-04" },
    { role: "Open a while", stage: "Applied", appliedDate: "2026-07-01" },
  ]);

  await expect(roles(page)).toHaveText(["Open a while", "Closed lately"]);
});

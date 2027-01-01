import { expect, test, type Locator, type Page } from "@playwright/test";

import {
  anEmail,
  laneFilter,
  moveAnnouncement,
  openRowMenu,
  registerThroughTheForm,
  seedApplications,
  seedCampaign,
  seedCustomFields,
  seedPlan,
} from "./support";

// The list where there is little room for it: phones, a phone on its side, and a laptop
// zoomed in until it is one.

const TEAM = "11111111-1111-4111-8111-111111111111";
const DAY = 86_400_000;

function inDays(days: number): string {
  return new Date(Date.now() + days * DAY).toISOString().slice(0, 10);
}

function table(page: Page): Locator {
  return page.getByRole("table", { name: "Applications" });
}

const ROWS = [
  {
    role: "Head of Product",
    companyName: "Skyscanner",
    stage: "Offer",
    offerDecisionDeadline: inDays(-2),
    appliedDate: inDays(-40),
    compensation: { amount: 110_000, currency: "GBP" },
    customFields: { [TEAM]: "Product" },
  },
  ...[1, 2].map((days) => ({
    role: `Engineer ${String(days)}`,
    companyName: "Monzo",
    stage: "Interview",
    appliedDate: inDays(-20),
    rounds: [{ scheduledAt: `${inDays(days)}T10:30:00Z`, type: "Technical" }],
  })),
  ...Array.from({ length: 12 }, (_, index) => ({
    role: `Analyst ${String(index)}`,
    companyName: "Acme",
    appliedDate: inDays(-30 - index),
    location: "London",
    workMode: "Hybrid",
    source: "LinkedIn",
  })),
];

async function signIn(page: Page, tier: "Free" | "Pro" = "Pro"): Promise<void> {
  const email = anEmail();
  await registerThroughTheForm(page, email);
  await seedPlan(email, tier);
  // So that the header has the line a phone gives to choosing between them.
  await seedCampaign(email, "Contracting");
  await seedCustomFields(email, [
    { id: TEAM, label: "Team", type: "SingleSelect", options: ["Platform", "Product"] },
    { id: "44444444-4444-4444-8444-444444444444", label: "Priority", type: "Number" },
  ]);
  await seedApplications(email, ROWS);
  await page.goto("/applications");
  await expect(table(page).getByRole("link").first()).toBeVisible();
}

/** How many rows can be read whole without scrolling, clear of a phone's bar. */
async function rowsInView(page: Page): Promise<number> {
  return page.evaluate(() => {
    const bar = [...document.querySelectorAll<HTMLElement>("nav, nav *")].find(
      (element) => getComputedStyle(element).position === "fixed",
    );
    const end = bar?.getBoundingClientRect().top ?? window.innerHeight;

    return [...document.querySelectorAll("tbody tr")].filter(
      (row) => row.getBoundingClientRect().bottom <= end,
    ).length;
  });
}

const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };

for (const { name, options, atLeast } of [
  { name: "a phone", options: PHONE, atLeast: 4 },
  {
    name: "the smallest phone",
    options: { ...PHONE, viewport: { width: 320, height: 640 } },
    atLeast: 1,
  },
  {
    name: "a phone on its side",
    options: { ...PHONE, viewport: { width: 844, height: 390 } },
    atLeast: 1,
  },
  { name: "a laptop at 200%", options: { viewport: { width: 720, height: 450 } }, atLeast: 1 },
]) {
  test.describe(name, () => {
    test.use(options);

    test(`shows ${String(atLeast)} or more applications without scrolling`, async ({ page }) => {
      await signIn(page);

      expect(await rowsInView(page)).toBeGreaterThanOrEqual(atLeast);
      await expect(page.getByRole("region", { name: "Next for you" })).toContainText(
        /Was due \d+\s\w+/,
      );
    });
  });
}

test.describe("on a phone", () => {
  test.use(PHONE);

  test("the search waits behind a button, and stays while there is something in it", async ({
    page,
  }) => {
    await signIn(page);
    const field = page.getByRole("searchbox");
    const toggle = page.getByRole("button", { name: "Search this list" });
    await expect(field).toBeHidden();

    await toggle.tap();
    await expect(field).toBeFocused();
    await field.fill("monzo");
    await expect(table(page).getByRole("rowheader")).toHaveCount(2);
    // Pressed again it does not hide what is narrowing the list.
    await toggle.tap();
    await expect(field).toBeVisible();

    await page.getByRole("button", { name: "Clear all" }).tap();
    await expect(table(page).getByRole("rowheader")).toHaveCount(15);
    await toggle.tap();
    await expect(field).toBeHidden();
  });

  test("what to show is a menu, and the panels keep their words", async ({ page }) => {
    await signIn(page);
    for (const name of ["Filter", "View"]) {
      await expect(page.getByText(name, { exact: true })).toBeVisible();
    }

    await page.getByRole("button", { name: "Show: All" }).tap();
    await page.getByRole("menuitemradio", { name: "Closed" }).tap();

    await expect(page.getByRole("button", { name: "Show: Closed" })).toBeVisible();
    await expect(page.getByText("No applications match Closed.")).toBeVisible();
  });

  test("the tools are one line, and wide enough to be read", async ({ page }) => {
    for (const width of [360, 375, 390, 430]) {
      await page.setViewportSize({ width, height: 844 });
      if (width === 360) await signIn(page);
      const tops = await Promise.all(
        ["Search this list", "Show: All", "Select", "Filter", "View"].map(
          async (name) =>
            (await page.getByRole("main").getByRole("button", { name, exact: true }).boundingBox())!
              .y,
        ),
      );
      expect(new Set(tops).size, `${String(width)}px`).toBe(1);
    }
  });

  test("says no more headings than it has cells, and keeps the date clear of the menu", async ({
    page,
  }) => {
    await signIn(page);

    const row = table(page).getByRole("row").nth(1);
    expect(await table(page).getByRole("columnheader").count()).toBe(
      (await row.getByRole("cell").count()) + 1,
    );

    const date = (await row.getByText(/^Was due/).boundingBox())!;
    const menu = (await row.getByRole("button").boundingBox())!;
    expect(date.x + date.width).toBeLessThanOrEqual(menu.x);
  });

  test("can show the pay, and never starts a line with a separator", async ({ page }) => {
    await signIn(page);
    await page.getByRole("button", { name: "View", exact: true }).tap();
    const panel = page.getByRole("dialog", { name: "View" });
    for (const name of ["Location", "Work mode", "Source", "Pay"]) {
      const choice = panel.getByRole("button", { name, exact: true });
      await choice.tap();
      await expect(choice).toHaveAttribute("aria-pressed", "true");
    }

    await expect(table(page).getByRole("rowheader").first()).toContainText("Skyscanner · £110,000");
    const caption = table(page).getByText("London").first();
    expect(await caption.evaluate((element) => element.textContent)).toBe(
      "Acme\u00a0· London\u00a0· Hybrid\u00a0· LinkedIn",
    );
  });

  test("does not tell a finger about a key", async ({ page }) => {
    await signIn(page);
    await openRowMenu(page, "Analyst 0 at Acme");
    await page.getByRole("menuitem", { name: "Screening" }).tap();

    await expect(moveAnnouncement(page)).toContainText("moved to Screening");
    await expect(moveAnnouncement(page)).not.toContainText("to undo", { useInnerText: true });
  });

  test("the filter panel holds still as it is filled in", async ({ page }) => {
    for (const viewport of [PHONE.viewport, { width: 320, height: 640 }]) {
      await page.setViewportSize(viewport);
      if (viewport === PHONE.viewport) await signIn(page);
      else await page.goto("/applications");

      await page.getByRole("button", { name: "Filter", exact: true }).tap();
      const panel = page.getByRole("dialog", { name: "Filter" });
      const field = panel.getByLabel("Field", { exact: true });
      await expect(field).toBeVisible();
      // Past the motion it opens with.
      await panel.evaluate((element) =>
        Promise.allSettled(element.getAnimations().map((animation) => animation.finished)),
      );
      const before = { panel: await panel.boundingBox(), field: await field.boundingBox() };

      await field.selectOption({ label: "Priority" });
      await expect(panel.getByLabel("Priority is exactly")).toBeVisible();

      expect({ panel: await panel.boundingBox(), field: await field.boundingBox() }).toEqual(
        before,
      );
      expect(await field.evaluate((element) => getComputedStyle(element).fontSize)).toBe("16px");
      await page.keyboard.press("Escape");
    }
  });

  test("the way to Pro is big enough to press", async ({ page }) => {
    await signIn(page, "Free");
    await page.getByRole("button", { name: "Filter", exact: true }).tap();

    const link = page.getByRole("dialog").getByRole("link", { name: "See what Pro includes" });
    // Once the panel has stopped growing into place.
    await expect
      .poll(async () => Math.round((await link.boundingBox())!.height))
      .toBeGreaterThanOrEqual(44);
  });
});

test.describe("a menu taller than the screen", () => {
  test.use({ ...PHONE, viewport: { width: 844, height: 390 } });

  test("says that there is more, until the end of it is in sight", async ({ page }) => {
    await signIn(page);
    const menu = await openRowMenu(page, "Head of Product at Skyscanner");
    const cue = menu.locator('[data-slot="menu-scroll-cue"]');
    const remove = menu.getByRole("menuitem", { name: "Delete" });
    await expect(cue).toBeVisible();
    await expect(remove).not.toBeInViewport({ ratio: 1 });

    await menu.evaluate((element) => {
      element.scrollTop = element.scrollHeight;
    });

    await expect(cue).toBeHidden();
    await expect(remove).toBeInViewport({ ratio: 1 });
    await remove.tap();
    await expect(page.getByRole("dialog")).toContainText("Delete Head of Product");
  });
});

test("one that fits says nothing of the kind", async ({ page }) => {
  await signIn(page);
  const menu = await openRowMenu(page, "Head of Product at Skyscanner");

  await expect(menu.getByRole("menuitem", { name: "Delete" })).toBeVisible();
  await expect(menu.locator('[data-slot="menu-scroll-cue"]')).toBeHidden();
  await page.keyboard.press("Escape");
  // And a wide screen has the radios, not the menu that stands in for them.
  await expect(page.getByRole("button", { name: /^Show:/ })).toBeHidden();
  await expect(laneFilter(page, "Offer")).toBeVisible();
});

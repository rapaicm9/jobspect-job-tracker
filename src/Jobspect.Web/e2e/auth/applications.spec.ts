import { expect, test, type Locator, type Page } from "@playwright/test";

import {
  anEmail,
  chooseShow,
  failCalls,
  failStageReads,
  moveAnnouncement,
  openRowMenu,
  registerThroughTheForm,
  seedApplications,
  seedCampaign,
  setOutage,
} from "./support";

// The densest screen in the product: how far every application got, what is next for
// each, and the moves the board offers. Two reads make it, so nothing here is fetched
// per row.

const DAY = 86_400_000;

function inDays(days: number): string {
  return new Date(Date.now() + days * DAY).toISOString().slice(0, 10);
}

const ROW = {
  role: "Frontend Engineer",
  companyName: "Acme",
  stage: "Applied",
  appliedDate: inDays(-12),
  source: "LinkedIn",
  compensation: { amount: 65000, currency: "GBP" },
  location: "London",
  workMode: "Hybrid",
};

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

function comingUp(page: Page): Locator {
  return page.getByRole("region", { name: "Next for you" });
}

async function signInWith(page: Page, rows: Record<string, unknown>[]): Promise<string> {
  const email = anEmail();
  await registerThroughTheForm(page, email);
  await seedApplications(email, rows);
  await page.goto("/applications");
  return email;
}

test.describe("a row", () => {
  test("says what it is, how far it got, what is next, how old it is and what it pays", async ({
    page,
  }) => {
    await signInWith(page, [{ ...ROW, applicationDeadline: inDays(2) }]);

    const row = rowOf(page, "Frontend Engineer");
    await expect(row.getByRole("rowheader")).toHaveText("Frontend EngineerAcme");
    await expect(row.getByRole("cell").nth(0)).toHaveText("Applied");
    await expect(row.getByRole("cell").nth(1)).toHaveText("Closes in 2 days");
    await expect(row.getByRole("cell").nth(2)).toHaveText("12 days ago", { useInnerText: true });
    await expect(row.getByRole("cell").nth(3)).toHaveText("£65,000");
    // The date itself, for a machine, and for anybody with the width for it.
    await expect(row.getByRole("cell").nth(2).locator("time")).toHaveAttribute(
      "datetime",
      ROW.appliedDate,
    );
    await page.setViewportSize({ width: 1440, height: 900 });
    await expect(row.getByRole("cell").nth(2)).toHaveText(/^\d+\s\w+ · 12 days ago$/, {
      useInnerText: true,
    });
  });

  test("leaves empty what there is nothing to say in, and keeps the longest in its column", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await signInWith(page, [
      { ...ROW, role: "Bare", compensation: null },
      {
        ...ROW,
        role: "Rupiah",
        // Whose date needs its year, and whose age is in the hundreds.
        appliedDate: inDays(-400),
        compensation: { amount: 1_250_000_000, currency: "IDR" },
      },
      { ...ROW, role: "Dollars", compensation: { amount: 1_400_000, currency: "USD" } },
    ]);

    await expect(rowOf(page, "Bare").getByRole("cell").nth(1)).toHaveText("", {
      useInnerText: true,
    });
    await expect(rowOf(page, "Bare").getByRole("cell").nth(3)).toHaveText("");
    await expect(rowOf(page, "Rupiah").getByRole("cell").nth(3)).toHaveText(/^IDR\s1\.25B$/);
    await expect(rowOf(page, "Dollars").getByRole("cell").nth(3)).toHaveText("US$1.4M");

    for (const role of ["Rupiah", "Dollars"]) {
      const pay = rowOf(page, role).getByRole("cell").nth(3);
      expect(await pay.evaluate((cell) => cell.scrollWidth - cell.clientWidth), role).toBe(0);

      const date = (await rowOf(page, role).locator("time").boundingBox())!;
      expect(date.x + date.width).toBeLessThan((await pay.boundingBox())!.x);
    }
  });

  test("keeps a closed one in the lane it ended in, and says so in words", async ({ page }) => {
    await signInWith(page, [
      { ...ROW, role: "Rejected late", stage: "Rejected", closedFrom: "Interview" },
      { ...ROW, role: "Still going", stage: "Interview" },
      { ...ROW, role: "Rejected early", stage: "Rejected", closedFrom: "Applied" },
    ]);

    const chipOf = async (role: string) =>
      (await rowOf(page, role)
        .getByText(/^(Rejected|Interview)$/)
        .boundingBox())!.x;

    expect(await chipOf("Rejected late")).toBe(await chipOf("Still going"));
    expect(await chipOf("Rejected early")).toBeLessThan(await chipOf("Rejected late"));
    await expect(rowOf(page, "Rejected late").getByRole("cell").first()).toHaveText(
      "Rejected at Interview",
    );
  });

  test("opens from anywhere on it", async ({ page }) => {
    await signInWith(page, [ROW]);
    const box = (await rowOf(page, "Frontend Engineer").boundingBox())!;

    // Over the lanes, a long way from the words.
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);

    await expect(page).toHaveURL(/\/applications\/[0-9a-f-]+$/);
  });

  test("names its campaign only when there are two to tell apart", async ({ page }) => {
    const email = anEmail();
    await registerThroughTheForm(page, email);
    const [first, second] = [
      await seedCampaign(email, "Permanent"),
      await seedCampaign(email, "Contracting"),
    ];
    await seedApplications(email, [
      { ...ROW, role: "One", campaignId: first },
      { ...ROW, role: "Two", campaignId: second },
    ]);

    await page.goto("/applications");
    await expect(rowOf(page, "One")).toContainText("Acme · Permanent");
    await expect(rowOf(page, "Two")).toContainText("Acme · Contracting");

    await page.goto(`/applications?campaignId=${second}`);
    await expect(rowOf(page, "Two")).toBeVisible();
    await expect(table(page)).not.toContainText("Contracting");
  });
});

test.describe("the order", () => {
  test("opens with what is due soonest, then newest applied first", async ({ page }) => {
    await signInWith(page, [
      { role: "Nothing, older", appliedDate: inDays(-9) },
      { role: "Decide", stage: "Offer", offerDecisionDeadline: inDays(6) },
      { role: "Nothing, newer", appliedDate: inDays(-2) },
      { role: "Closes", applicationDeadline: inDays(4) },
      {
        role: "Interview",
        stage: "Interview",
        rounds: [{ scheduledAt: `${inDays(5)}T09:00:00Z` }],
      },
    ]);

    await expect(roles(page)).toHaveText([
      "Closes",
      "Interview",
      "Decide",
      "Nothing, newer",
      "Nothing, older",
    ]);
    await expect(table(page).getByRole("columnheader", { name: "Next date" })).toHaveAttribute(
      "aria-sort",
      "ascending",
    );
  });
});

test.describe("next for you", () => {
  test("shows the user's own dates, and not when a posting closes", async ({ page }) => {
    await signInWith(page, [
      { ...ROW, role: "Closes first", applicationDeadline: inDays(1) },
      {
        ...ROW,
        role: "Backend Engineer",
        companyName: "Monzo",
        stage: "Interview",
        rounds: [{ scheduledAt: `${inDays(1)}T10:30:00Z`, type: "Technical" }],
      },
      { ...ROW, role: "Staff Engineer", stage: "Offer", offerDecisionDeadline: inDays(1) },
    ]);

    const dates = comingUp(page).getByRole("listitem");
    await expect(dates).toHaveCount(2);
    await expect(dates.first()).toContainText("Tomorrow, 10:30");
    await expect(dates.first()).toContainText("Technical interview: Backend Engineer at Monzo");
    await expect(dates.last()).toContainText("Decide on the offer: Staff Engineer at Acme");

    await dates.first().getByRole("link").click();
    await expect(page.getByRole("heading", { name: "Backend Engineer" })).toBeVisible();
  });

  test("says so when nothing is due", async ({ page }) => {
    await signInWith(page, [{ ...ROW, applicationDeadline: inDays(1) }]);

    await expect(rowOf(page, "Frontend Engineer")).toBeVisible();
    await expect(comingUp(page)).toContainText("Nothing due.");
    await expect(comingUp(page).getByRole("listitem")).toHaveCount(0);
  });

  test("leads with a late answer, then an interview with no result, here and in the list", async ({
    page,
  }) => {
    await signInWith(page, [
      { ...ROW, role: "Undated" },
      {
        ...ROW,
        role: "Tomorrow",
        stage: "Interview",
        rounds: [{ scheduledAt: `${inDays(1)}T10:30:00Z`, type: "Technical" }],
      },
      {
        ...ROW,
        role: "Interviewed",
        stage: "Interview",
        rounds: [{ scheduledAt: `${inDays(-3)}T10:30:00Z` }],
      },
      {
        ...ROW,
        role: "Long silent",
        stage: "Interview",
        appliedDate: inDays(-40),
        rounds: [{ scheduledAt: `${inDays(-20)}T10:30:00Z` }],
      },
      { ...ROW, role: "Late", stage: "Offer", offerDecisionDeadline: inDays(-1) },
    ]);

    const dates = comingUp(page).getByRole("listitem");
    await expect(dates).toHaveCount(3);
    await expect(dates.nth(0)).toContainText(/Was due \d+\s\w+.*Answer the offer: Late at Acme/);
    await expect(dates.nth(1)).toContainText(
      /Interviewed \d+\s\w+.*Record how it went: Interviewed/,
    );
    await expect(dates.nth(2)).toContainText("Tomorrow, 10:30");

    // The list goes by the dates themselves, and lets a long silence drop.
    await expect(roles(page)).toHaveText([
      "Interviewed",
      "Late",
      "Tomorrow",
      "Undated",
      "Long silent",
    ]);
    await expect(rowOf(page, "Long silent").getByRole("cell").nth(1)).toHaveText(
      /^Interviewed \d+\s\w+$/,
    );
    await expect(rowOf(page, "Late").getByRole("cell").nth(1)).toHaveText(/^Was due \d+\s\w+$/);
  });

  test("stops asking once the result is recorded", async ({ page }) => {
    const id = "44444444-4444-4444-8444-444444444444";
    await signInWith(page, [
      { ...ROW, id, stage: "Interview", rounds: [{ scheduledAt: `${inDays(-1)}T10:30:00Z` }] },
    ]);
    await expect(comingUp(page)).toContainText("Interviewed yesterday");

    await comingUp(page).getByRole("link").click();
    await page.getByRole("button", { name: /^Edit interview on/ }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Outcome").click();
    await page.getByRole("option", { name: "Passed" }).click();
    await dialog.getByRole("button", { name: /^Save/ }).click();
    await expect(dialog).toBeHidden();
    await page.goto("/applications");

    await expect(comingUp(page)).toContainText("Nothing due.");
    await expect(rowOf(page, "Frontend Engineer").getByRole("cell").nth(1)).toHaveText("", {
      useInnerText: true,
    });
  });

  test("on a phone, keeps the others behind a button", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await signInWith(
      page,
      [1, 2, 3].map((days) => ({
        ...ROW,
        role: `Engineer ${String(days)}`,
        stage: "Interview",
        rounds: [{ scheduledAt: `${inDays(days)}T09:00:00Z`, type: "Technical" }],
      })),
    );
    const dates = comingUp(page).getByRole("listitem");
    const more = comingUp(page).getByRole("button", { name: "2 more" });
    await expect(dates).toHaveCount(1);

    await more.click();
    await expect(dates).toHaveCount(3);
    const less = comingUp(page).getByRole("button", { name: "Less" });
    await expect(less).toHaveAttribute("aria-expanded", "true");
    await less.click();
    await expect(dates).toHaveCount(1);
  });

  for (const width of [1440, 1100, 768, 390, 320]) {
    test(`leaves the list where it is at ${String(width)}px, whatever it holds`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 });
      const email = await signInWith(page, [ROW]);
      const top = async () => (await table(page).boundingBox())!.y;
      const nothing = await top();

      const long = {
        ...ROW,
        role: "Senior Policy and Regulatory Affairs Adviser (Fixed Term, 18 months)",
        companyName: "Department for Energy Security and Net Zero",
      };
      const round = (days: number) => [{ scheduledAt: `${inDays(days)}T10:30:00Z` }];
      const states = {
        "one short date": [{ ...ROW, stage: "Interview", rounds: round(1) }],
        "one long one": [{ ...long, stage: "Offer", offerDecisionDeadline: inDays(-2) }],
        "three of them": [-2, 1, 3].map((days) => ({
          ...long,
          stage: "Interview",
          rounds: round(days),
        })),
      };
      for (const [name, rows] of Object.entries(states)) {
        await seedApplications(email, rows);
        await page.reload();
        await expect(comingUp(page).getByRole("link").first()).toBeVisible();
        expect(await top(), name).toBe(nothing);
      }

      await failStageReads(email, ["Applied", "Screening", "Interview", "Offer"]);
      await page.reload();
      await expect(comingUp(page)).toContainText("could not be loaded");
      expect(await top(), "one that failed").toBe(nothing);
    });
  }

  test("says when it could not be read, and leaves the list alone", async ({ page }) => {
    const email = await signInWith(page, [ROW]);
    await failStageReads(email, ["Applied", "Screening", "Interview", "Offer"]);
    await page.reload();

    await expect(page.getByText("What is next for you could not be loaded.")).toBeVisible();
    await expect(rowOf(page, "Frontend Engineer")).toBeVisible();
  });
});

test.describe("the menu on a row", () => {
  test("moves the application, changes the row where it is, and can be undone", async ({
    page,
  }) => {
    await signInWith(page, [
      { ...ROW, role: "First", appliedDate: inDays(-1) },
      { ...ROW, role: "Second", appliedDate: inDays(-2) },
    ]);

    await openRowMenu(page, "Second at Acme");
    await page.getByRole("menuitem", { name: "Interview" }).click();

    await expect(moveAnnouncement(page)).toContainText("Second at Acme moved to Interview.");
    await expect(rowOf(page, "Second").getByRole("cell").first()).toHaveText("Interview");
    await expect(page.getByRole("button", { name: "Move or delete Second at Acme" })).toBeFocused();

    await page.getByRole("button", { name: /^Undo/ }).click();
    await expect(moveAnnouncement(page)).toContainText("Second at Acme is back in Applied.");
    await expect(rowOf(page, "Second").getByRole("cell").first()).toHaveText("Applied");

    // The server's, and not only what the list says.
    await page.reload();
    await expect(rowOf(page, "Second").getByRole("cell").first()).toHaveText("Applied");
  });

  test("closes one where it stood, and leaves it under a filter it no longer matches", async ({
    page,
  }) => {
    await signInWith(page, [
      {
        ...ROW,
        stage: "Interview",
        rounds: [{ scheduledAt: `${inDays(1)}T10:30:00Z`, type: "Technical" }],
      },
    ]);
    await chooseShow(page, "Active");
    await expect(page).toHaveURL(/stage=/);
    // Or this would be closed out of the list before, and never have been in this one.
    await expect(page.locator("#list-status")).toHaveText("List updated.");

    await openRowMenu(page, "Frontend Engineer at Acme");
    await page.getByRole("menuitem", { name: /Rejected/ }).click();

    const row = rowOf(page, "Frontend Engineer");
    await expect(row.getByRole("cell").first()).toHaveText("Rejected at Interview");
    await expect(row.getByRole("cell").nth(1)).toHaveText("", { useInnerText: true });
    // The strip is the page's, and the write brought it back up to date.
    await expect(comingUp(page)).toContainText("Nothing due.");
  });

  test("brings back an interview along with the application it was on", async ({ page }) => {
    // A closed row carries no interview, so this is only right if the row was read again.
    await signInWith(page, [
      {
        ...ROW,
        stage: "Ghosted",
        closedFrom: "Interview",
        rounds: [{ scheduledAt: `${inDays(1)}T10:30:00Z` }],
      },
    ]);

    await openRowMenu(page, "Frontend Engineer at Acme");
    await page.getByRole("menuitem", { name: "Interview" }).click();

    await expect(rowOf(page, "Frontend Engineer").getByRole("cell").nth(1)).toHaveText(
      "Interview tomorrow",
    );
  });

  test("says a refusal, keeps the row, and tries again when asked", async ({ page }) => {
    const email = await signInWith(page, [ROW]);
    await failCalls(email, ["transition-unavailable"]);

    await openRowMenu(page, "Frontend Engineer at Acme");
    await page.getByRole("menuitem", { name: "Screening" }).click();

    const alert = page.getByRole("alert").filter({ hasText: "was not moved" });
    await expect(alert).toContainText("Frontend Engineer at Acme was not moved.");
    await expect(rowOf(page, "Frontend Engineer").getByRole("cell").first()).toHaveText("Applied");

    await failCalls(email, []);
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(moveAnnouncement(page)).toContainText("moved to Screening");
  });

  test("offers the date a move has made necessary, and opens where it is entered", async ({
    page,
  }) => {
    await signInWith(page, [{ ...ROW, companyId: "77777777-7777-4777-8777-777777777777" }]);

    await openRowMenu(page, "Frontend Engineer at Acme");
    await page.getByRole("menuitem", { name: "Interview" }).click();
    await page.getByRole("link", { name: "Add interview date" }).click();

    const dialog = page.getByRole("dialog", { name: "Add interview" });
    await expect(dialog).toBeVisible();
    // The question leaves the address once it has been answered, so that coming back
    // does not ask it again.
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(dialog).toBeHidden();
    await expect(page).toHaveURL(/\/applications\/[0-9a-f-]+$/);

    await page.goto("/applications");
    await openRowMenu(page, "Frontend Engineer at Acme");
    await page.getByRole("menuitem", { name: "Offer" }).click();
    await page.getByRole("link", { name: "Add decision date" }).click();

    const decision = page.getByLabel("Offer decision by");
    await expect(decision).toBeFocused();
    await decision.fill(inDays(5));
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(decision).toBeHidden();
    await expect(page).toHaveURL(/\/applications\/[0-9a-f-]+$/);

    await page.goto("/applications");
    await expect(comingUp(page)).toContainText("Decide on the offer: Frontend Engineer at Acme");
  });

  test("offers no date for one that has it", async ({ page }) => {
    await signInWith(page, [
      { ...ROW, stage: "Screening", rounds: [{ scheduledAt: `${inDays(4)}T10:30:00Z` }] },
    ]);

    await openRowMenu(page, "Frontend Engineer at Acme");
    await page.getByRole("menuitem", { name: "Interview" }).click();

    await expect(moveAnnouncement(page)).toContainText("moved to Interview");
    await expect(page.getByRole("link", { name: "Add interview date" })).toHaveCount(0);
  });

  test("offers no undo for reopening an accepted offer, which cannot be put back", async ({
    page,
  }) => {
    await signInWith(page, [{ ...ROW, stage: "Accepted", closedFrom: "Offer" }]);

    await openRowMenu(page, "Frontend Engineer at Acme");
    await page.getByRole("menuitem", { name: "Interview" }).click();

    await expect(moveAnnouncement(page)).toContainText("moved to Interview");
    await expect(page.getByRole("button", { name: /^Undo/ })).toHaveCount(0);
  });
});

test.describe("the view menu", () => {
  test("puts details beside the company, and remembers them", async ({ page }) => {
    await signInWith(page, [ROW]);
    const line = rowOf(page, "Frontend Engineer").getByRole("rowheader");
    await expect(line).toHaveText("Frontend EngineerAcme");

    await page.getByRole("button", { name: "View", exact: true }).click();
    for (const detail of ["Source", "Location", "Work mode"]) {
      const button = page.getByRole("button", { name: detail, exact: true });
      await button.click();
      await expect(button).toHaveAttribute("aria-pressed", "true");
    }
    // In one order, whichever they were asked for in.
    await expect(line).toHaveText("Frontend EngineerAcme · London · Hybrid · LinkedIn");

    // The cookie, not the URL: a preference travels with the browser rather than
    // with a link somebody shares.
    await page.goto("/applications");
    await expect(line).toHaveText("Frontend EngineerAcme · London · Hybrid · LinkedIn");
  });

  test("makes the rows shorter, whatever is on them", async ({ page }) => {
    const long = {
      ...ROW,
      role: "Engineer",
      companyName: "Department for Energy Security and Net Zero",
      location: "Newcastle upon Tyne, or anywhere within an hour of it",
    };
    await signInWith(page, [
      long,
      { ...long, role: "Senior Policy and Regulatory Affairs Adviser (Fixed Term, 18 months)" },
      { ...ROW, role: "Analyst", companyName: null },
    ]);
    const heights = () =>
      table(page)
        .getByRole("row")
        .evaluateAll((rows) =>
          rows.slice(1).map((row) => Math.round(row.getBoundingClientRect().height)),
        );
    // With nothing under the role as well.
    expect(Math.round((await rowOf(page, "Analyst").boundingBox())!.height)).toBe(45);

    await page.getByRole("button", { name: "View", exact: true }).click();
    await page.getByRole("button", { name: "Location", exact: true }).click();
    await page.getByText("Compact", { exact: true }).click();
    await expect(page.getByRole("radio", { name: "Compact" })).toBeChecked();
    // The choice shows at once, and the rows follow when the server has it.
    await expect.poll(heights).toEqual([32, 32, 32]);
    await expect(rowOf(page, "Engineer").first()).toContainText("Newcastle upon Tyne");

    // Just above where the columns begin, which is where there is least room.
    await page.setViewportSize({ width: 1024, height: 900 });
    expect(await heights()).toEqual([32, 32, 32]);
  });
});

test.describe("with nothing to show", () => {
  test("says the list is empty rather than broken", async ({ page }) => {
    await signInWith(page, []);

    await expect(page.getByText("No applications yet")).toBeVisible();
    // An account with nothing recorded has not failed at anything, so no error
    // wording and no controls for a table that is not there.
    await expect(table(page)).toBeHidden();
    await expect(page.getByRole("button", { name: "View", exact: true })).toBeHidden();
  });

  test("shows no count of anything, anywhere", async ({ page }) => {
    await signInWith(page, [ROW, { ...ROW, role: "Backend Engineer" }]);

    // The API returns no total by design, so a number on this screen could only
    // be a count of what happens to be loaded - which reads as a total and is
    // not one.
    await expect(page.getByText(/\b2 applications?\b/i)).toHaveCount(0);
    await expect(page.getByText(/showing/i)).toHaveCount(0);
  });
});

test.describe("while it loads", () => {
  for (const [width, height] of [
    [1440, 844],
    [390, 844],
    [720, 450],
  ] as const) {
    const size = `${String(width)}x${String(height)}`;
    test(`what stands in for it is where it will be at ${size}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      const email = await signInWith(
        page,
        [1, 2, 3].map((days) => ({
          role: `Engineer ${String(days)}`,
          companyName: "Acme",
          stage: "Interview",
          rounds: [{ scheduledAt: `${inDays(days)}T09:00:00Z`, type: "Technical" }],
        })),
      );

      await page.goto("/settings");
      // Until the loading screen has been fetched ahead of the click. Without it the
      // click may well have the list ready with the rest of it.
      await page.waitForLoadState("networkidle");
      await setOutage(email, { mode: "slow" });
      await page.getByRole("navigation", { name: "Primary" }).getByText("Applications").click();

      // After the title, the button, and the heading and the dates of what is next.
      const search = page.locator('main [data-slot="skeleton"]').nth(4);
      await expect(search).toBeVisible();
      const stood = (await search.boundingBox())!;
      const second = (await page.locator("main [data-skeleton-row]").nth(1).boundingBox())!;

      // On a phone the search is put away, and one bar stands for the whole line.
      const isPhone = width < 640;
      const stands = isPhone
        ? page.getByRole("button", { name: "Search this list" })
        : page.getByRole("searchbox");
      await expect(stands).toBeVisible({ timeout: 20_000 });
      const { y, width: wide, height: tall } = (await stands.boundingBox())!;
      expect(Math.abs(y - stood.y), "down").toBeLessThanOrEqual(1);
      if (!isPhone) expect(Math.abs(wide - stood.width), "wider").toBeLessThanOrEqual(1);
      expect(Math.abs(tall - stood.height), "taller").toBeLessThanOrEqual(1);

      const row = (await rowOf(page, "Engineer 2").boundingBox())!;
      expect(Math.abs(row.y - second.y), "the second row, down").toBeLessThanOrEqual(1);
      expect(Math.abs(row.height - second.height), "a row, taller").toBeLessThanOrEqual(1);
    });
  }
});

test.describe("at every width", () => {
  const LONG = {
    ...ROW,
    role: "Senior Policy and Regulatory Affairs Adviser (Fixed Term, 18 months)",
    companyName: "Department for Energy Security and Net Zero",
    applicationDeadline: inDays(1),
    compensation: { amount: 1_400_000, currency: "USD" },
  };

  for (const width of [320, 390, 768, 1024, 1280, 1440]) {
    test(`fits ${String(width)}px, with the headings over the lanes`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await signInWith(page, [
        LONG,
        { ...ROW, role: "Accepted one", stage: "Accepted", closedFrom: "Offer" },
        { ...ROW, role: "Withdrawn one", stage: "Withdrawn", closedFrom: "Offer" },
        { ...ROW, role: "At screening", stage: "Screening" },
      ]);

      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow).toBe(0);

      const headings = page.getByRole("group", { name: "Filter by stage" });
      const lane = (await headings.getByRole("button", { name: "Screening" }).boundingBox())!;
      const chip = (await rowOf(page, "At screening")
        .getByText("Screening", { exact: true })
        .boundingBox())!;
      expect(chip.x).toBeGreaterThan(lane.x);
      expect(chip.x).toBeLessThan(lane.x + lane.width);

      // The widest outcome in the last lane is what runs out of room first.
      for (const role of ["Accepted one", "Withdrawn one"]) {
        const row = rowOf(page, role);
        const edge = (await row.boundingBox())!;
        const outcome = (await row.getByText(/^(Accepted|Withdrawn)$/).boundingBox())!;
        expect(outcome.x + outcome.width).toBeLessThanOrEqual(edge.x + edge.width + 0.5);
      }
    });
  }

  test("on a phone, keeps the date and the menu, and gives the age where no date is", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await signInWith(page, [LONG, { ...ROW, role: "Undated" }]);

    await expect(rowOf(page, "Senior Policy")).toContainText("Closes tomorrow");
    await expect(rowOf(page, "Undated").getByText("Applied 12 days ago")).toBeVisible();
    await expect(page.getByText("£65,000")).toBeHidden();
    await expect(
      page.getByRole("button", { name: "Move or delete Undated at Acme" }),
    ).toBeVisible();
  });
});

import { AxeBuilder } from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import { applyTheme, expectTheme } from "../theme";

import {
  analyticsRequests,
  anEmail,
  failCalls,
  registerThroughTheForm,
  seedAnalytics,
  seedApplications,
  seedCampaign,
  seedCustomFields,
  seedPlan,
  setOutage,
} from "./support";

// Figures that are absent must read as absent, one broken panel must leave the
// rest standing, and every chart has to be there without its drawing.

function panel(page: Page, name: string) {
  return page.locator("section").filter({
    has: page.getByRole("heading", { level: 2, name, exact: true }),
  });
}

/** Wherever it is: in the weekly chart, or in a panel of its own without one. */
function weeklyGoal(page: Page) {
  return page.getByRole("group", { name: "Weekly goal" });
}

/** The panels in the order they are read. */
function panelTitles(page: Page) {
  return page.getByRole("main").getByRole("heading", { level: 2 });
}

const DAY = 24 * 60 * 60 * 1000;

/** The Monday a number of weeks ago, in UTC, which is the account's zone. */
function monday(weeksAgo: number): string {
  const now = new Date();
  const sinceMonday = (now.getUTCDay() + 6) % 7;
  return new Date(now.getTime() - (sinceMonday + weeksAgo * 7) * DAY).toISOString().slice(0, 10);
}

const FIRST_APPLIED = monday(5);

/** Two of these skipped Screening, so more reached Interview than Screening. */
const INSIGHTS = {
  firstApplied: FIRST_APPLIED,
  stages: [
    {
      stage: "Applied",
      reached: 20,
      wentFurther: 5,
      stillThere: 7,
      ended: [
        { outcome: "Rejected", count: 5 },
        { outcome: "Ghosted", count: 2 },
        { outcome: "Withdrawn", count: 1 },
      ],
    },
    { stage: "Screening", reached: 3, wentFurther: 3, stillThere: 0, ended: [] },
    {
      stage: "Interview",
      reached: 5,
      wentFurther: 1,
      stillThere: 0,
      ended: [{ outcome: "Rejected", count: 4 }],
    },
    { stage: "Offer", reached: 1, wentFurther: 0, stillThere: 1, ended: [] },
  ],
  funnel: { total: 20, responded: 9, reachedScreening: 3, reachedInterview: 5, reachedOffer: 1 },
  rates: { response: 0.45, interview: 0.25, offer: 0.05 },
  timing: {
    medianDaysToFirstResponse: 6.5,
    firstResponseSamples: 9,
    medianDaysToOffer: null,
    offerSamples: 0,
    timeInStage: [{ stage: "Applied", medianDays: 6.5, samples: 9 }],
  },
  trend: [
    { weekStarting: monday(5), count: 8 },
    { weekStarting: monday(3), count: 7 },
    { weekStarting: monday(0), count: 5 },
  ],
  breakdowns: {
    source: [
      { value: null, count: 12, responded: 4 },
      { value: "LinkedIn", count: 8, responded: 5 },
    ],
    workMode: [{ value: "Remote", count: 20, responded: 9 }],
  },
};

async function openAsPro(page: Page, seed: Record<string, unknown> = {}): Promise<string> {
  const email = anEmail();
  await registerThroughTheForm(page, email);
  await seedPlan(email, "Pro");
  await seedApplications(email, [{ stage: "Applied" }]);
  await seedAnalytics(email, { insights: INSIGHTS, ...seed });
  await page.goto("/analytics");
  await expect(weeklyGoal(page)).toBeVisible();

  return email;
}

/** Collects refusals from the first byte, before anything on the page can run. */
async function watchPolicy(page: Page): Promise<() => Promise<string[]>> {
  await page.addInitScript(() => {
    const seen: string[] = [];
    Object.assign(window, { __violations: seen });
    document.addEventListener("securitypolicyviolation", (event) => {
      seen.push(`${event.effectiveDirective} ${event.sourceFile} ${event.sample}`);
    });
  });

  return () => page.evaluate(() => (window as unknown as { __violations: string[] }).__violations);
}

test.describe("the charts", () => {
  test("draw at full size under the content security policy", async ({ page }) => {
    const violations = await watchPolicy(page);
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));

    const email = anEmail();
    await registerThroughTheForm(page, email);
    await seedApplications(email, [
      { stage: "Applied" },
      { stage: "Applied" },
      { stage: "Offer" },
      { stage: "Ghosted" },
    ]);

    // The baseline: whatever the shell itself does on a screen with no chart.
    await page.goto("/settings");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    const shell = await violations();

    await page.goto("/analytics");
    const charts = panel(page, "Where applications are now").locator("svg.recharts-surface");
    await expect(charts).toHaveCount(2);

    for (const chart of await charts.all()) {
      const box = await chart.boundingBox();
      expect(box?.width).toBeGreaterThan(300);
      // Four rows, as tall as the names beside them.
      expect(box?.height).toBe(128);
    }
    await expect(charts.locator("[data-part=done]")).toHaveCount(3);

    // A stage with nothing in it still says so. Five of the eight here.
    const figures = panel(page, "Where applications are now").getByRole("definition");
    await expect(figures.filter({ hasText: /^0$/ })).toHaveCount(5);

    expect(await violations()).toHaveLength(shell.length);
    expect(errors).toEqual([]);
  });

  test("draw a bar of one as long among the open as among the closed", async ({ page }) => {
    const email = anEmail();
    await registerThroughTheForm(page, email);
    await seedApplications(email, [
      { stage: "Applied" },
      ...Array.from({ length: 1000 }, () => ({ stage: "Rejected" as const })),
    ]);

    await page.goto("/analytics");
    const charts = panel(page, "Where applications are now").locator("svg.recharts-surface");
    await expect(charts).toHaveCount(2);

    // Side by side, then one over the other. A longer figure may not take from its bars.
    for (const width of [1280, 768]) {
      await page.setViewportSize({ width, height: 900 });
      await expect
        .poll(async () => {
          const [open, closed] = await Promise.all([
            charts.first().boundingBox(),
            charts.last().boundingBox(),
          ]);
          return Math.abs((open?.width ?? 0) - (closed?.width ?? Infinity));
        })
        .toBeLessThan(0.5);
    }
  });

  test("cost nothing on a screen that has none", async ({ page }) => {
    const withRecharts: string[] = [];
    const reading: Promise<void>[] = [];
    page.on("response", (response) => {
      if (!response.url().endsWith(".js")) return;
      reading.push(
        response
          .text()
          .then((body) => {
            if (body.includes("recharts-surface")) withRecharts.push(response.url());
          })
          // A chunk whose page navigated away has no body left to read.
          .catch(() => undefined),
      );
    });

    const email = anEmail();
    await registerThroughTheForm(page, email);
    await seedApplications(email, [{ stage: "Applied" }]);
    await page.goto("/applications");
    await expect(page.getByRole("table", { name: "Applications" })).toBeVisible();
    await page.waitForLoadState("networkidle");
    await Promise.all(reading);
    expect(withRecharts).toEqual([]);

    // And the check can see it, on the screen that does have one.
    await page.goto("/analytics");
    await expect(page.locator("svg.recharts-surface").first()).toBeVisible();
    await Promise.all(reading);
    expect(withRecharts).not.toEqual([]);
  });

  test("leave their figures behind when the drawing cannot be fetched", async ({ page }) => {
    const email = anEmail();
    await registerThroughTheForm(page, email);
    await seedApplications(email, [{ stage: "Applied" }]);

    // Only the chunk that names Recharts' own class is refused.
    await page.route("**/_next/static/chunks/**", async (route) => {
      const response = await route.fetch();
      const isChart = (await response.text()).includes("recharts-surface");
      await (isChart ? route.abort() : route.fulfill({ response }));
    });

    await page.goto("/analytics");

    const overview = panel(page, "Where applications are now");
    await expect(overview.getByText("This chart could not be drawn.")).toHaveCount(2);
    await overview.getByText("Show as a table").click();
    await expect(overview.getByRole("row", { name: "Applied 1" })).toBeVisible();
    await expect(overview.getByRole("row", { name: "Offer 0" })).toBeVisible();
  });
});

test.describe("the overview", () => {
  test("offers the first application instead of drawing zeros", async ({ page }) => {
    const email = anEmail();
    await registerThroughTheForm(page, email);
    await page.goto("/analytics");

    const main = page.getByRole("main");
    await expect(main).toContainText("Nothing to measure yet");
    await expect(main.getByRole("link", { name: "Add application" })).toHaveCount(1);
    await expect(page.locator("svg.recharts-surface")).toHaveCount(0);

    // A goal is worth setting before the first one is sent.
    await seedPlan(email, "Pro");
    await page.reload();
    await expect(panelTitles(page)).toHaveText(["Weekly goal"]);
    await expect(main).toContainText("Nothing to measure yet");
    await expect(page.getByText("0%")).toHaveCount(0);

    const second = await seedCampaign(email, "Contracting");
    await seedApplications(email, [{}]);
    await page.goto(`/analytics?campaignId=${second}`);
    await expect(main).toContainText("Nothing in Contracting yet");
  });

  test("counts one campaign when one is chosen", async ({ page }) => {
    const email = anEmail();
    await registerThroughTheForm(page, email);
    const second = await seedCampaign(email, "Contracting");
    await seedApplications(email, [{}, {}, { campaignId: second }]);

    await page.goto("/analytics");
    await expect(panel(page, "Where applications are now")).toContainText("3 open");

    await page.getByLabel("Campaign").selectOption(second);
    await expect(panel(page, "Where applications are now")).toContainText("1 open");
  });

  test("says so when it could not be read", async ({ page }) => {
    const email = anEmail();
    await registerThroughTheForm(page, email);
    await failCalls(email, ["analytics-overview"]);
    await page.goto("/analytics");

    await expect(panel(page, "Where applications are now")).toContainText("could not be loaded");
  });
});

test.describe("insights", () => {
  test("are described but never requested for a free account", async ({ page }) => {
    const email = anEmail();
    await registerThroughTheForm(page, email);
    await seedApplications(email, [{}]);
    await page.goto("/analytics");

    const locked = panel(page, "What Pro adds");
    await expect(locked).toContainText("From what you have already recorded, Pro shows:");
    await expect(locked).toContainText("How many get a reply, and how long it takes");
    // Once, for the whole page.
    await expect(page.getByRole("link", { name: "See what Pro includes" })).toHaveCount(1);
    await expect(page.getByRole("main")).not.toContainText("how long each stage takes");

    const requests = await analyticsRequests(email);
    expect(requests).toContain("overview");
    expect(requests).not.toContain("insights");
  });

  test("name the stage that stops most of what reaches it, and how they ended", async ({
    page,
  }) => {
    await openAsPro(page);
    const progress = panel(page, "How far applications got");

    // Applied stopped more of them, out of thirteen that are no longer waiting.
    await expect(progress).toContainText(
      "Interview is where the search stalls: 4 of 5 stopped there.",
    );
    await expect(progress.locator("[data-part=stall]")).toHaveCount(1);
    await expect(progress).toContainText("5 (25%)");

    const applied = progress.getByRole("listitem").filter({ hasText: /^Applied/ });
    await expect(applied).toContainText("5 went further");
    await expect(applied).toContainText("7 still waiting");
    await expect(applied).toContainText("7 stopped");
    await expect(applied).toContainText(/Rejected5.*Ghosted2.*Withdrawn1/);
    await expect(applied).toContainText("Usually 6.5 days, from 9 applications");

    // Nothing goes further than an offer.
    const offer = progress.getByRole("listitem").filter({ hasText: /^Offer/ });
    await expect(offer).toContainText("0 accepted");
    await expect(offer).toContainText("No typical time yet");
  });

  test("do not call an application that is waiting one that stopped", async ({ page }) => {
    const email = anEmail();
    await registerThroughTheForm(page, email);
    await seedPlan(email, "Pro");
    await seedApplications(email, [{}, {}, {}]);
    await page.goto("/analytics");

    const progress = panel(page, "How far applications got");
    await expect(progress).toContainText(
      "Nothing has stopped yet. 3 are waiting for a first reply.",
    );
    await expect(progress.locator("[data-part=open]")).toHaveCount(1);
    await expect(progress.locator("[data-part=stall], [data-part=stopped]")).toHaveCount(0);
  });

  test("say what period they cover", async ({ page }) => {
    await openAsPro(page);

    const day = new Intl.DateTimeFormat("en-GB", {
      timeZone: "UTC",
      day: "numeric",
      month: "short",
      year: "numeric",
    }).format(new Date(`${FIRST_APPLIED}T00:00:00Z`));
    await expect(page.getByText(`20 applications since ${day}.`)).toBeVisible();
  });

  test("say how many replied out of how many, and name a median nobody has yet", async ({
    page,
  }) => {
    await openAsPro(page);

    const replies = panel(page, "Replies");
    await expect(replies).toContainText("Got a reply45%9 of 20 applications");
    await expect(replies).toContainText("To a first reply6.5 daysfrom 9 applications");
    await expect(replies).toContainText("To an offerNot enough data");
  });

  test("say which sources heard back, and keep the ones not recorded", async ({ page }) => {
    await openAsPro(page);

    const chart = panel(page, "Where you found them");
    await expect(chart).toContainText("8 sent, 5 replied");
    await expect(chart).toContainText("12 sent, 4 replied");
    await expect(chart).toContainText("Not recorded");
  });

  test("draw a line with its gaps filled, or no line at all", async ({ page }) => {
    const email = await openAsPro(page);

    const trend = panel(page, "Applications a week");
    await expect(trend.locator(".recharts-line-dot")).toHaveCount(6);
    await expect(trend).toContainText("The hollow point is this week so far.");

    await seedAnalytics(email, { insights: { ...INSIGHTS, trend: INSIGHTS.trend.slice(-1) } });
    await page.reload();
    await expect(trend).toContainText("sent over 1 week, 5 of them this week");
    await expect(trend.locator("svg")).toHaveCount(0);
  });

  test("fail without taking the rest of the page down", async ({ page }) => {
    const email = await openAsPro(page, { goal: { target: 8, applied: 3 } });
    await failCalls(email, ["analytics-insights"]);
    await page.reload();

    await expect(panel(page, "How far applications got")).toContainText("could not be loaded");
    await expect(panel(page, "Where applications are now")).toContainText("1 open");
    await expect(weeklyGoal(page)).toContainText("3 of 8");
  });
});

test.describe("the weekly goal", () => {
  test("is an invitation with no number until one is set", async ({ page }) => {
    await openAsPro(page);
    const goal = weeklyGoal(page);
    await expect(goal).not.toContainText(/\d/);

    await goal.getByRole("button", { name: "Set a goal" }).click();
    await goal.getByLabel("Applications a week").fill("0");
    await goal.getByRole("button", { name: "Save goal" }).click();
    await expect(goal).toContainText("Choose a number from 1 to 100.");

    await goal.getByLabel("Applications a week").fill("8");
    await goal.getByRole("button", { name: "Save goal" }).click();
    await expect(goal).toContainText("0 of 8");

    await goal.getByRole("button", { name: "Change goal" }).click();
    await goal.getByLabel("Applications a week").fill("5");
    await goal.getByRole("button", { name: "Save goal" }).click();
    await expect(goal).toContainText("0 of 5");

    await goal.getByRole("button", { name: "Clear goal" }).click();
    await expect(goal.getByRole("button", { name: "Set a goal" })).toBeVisible();
    await expect(goal).not.toContainText(/\d/);
  });

  test("is one of the things Pro adds, and not a panel of its own, before one is set", async ({
    page,
  }) => {
    await registerThroughTheForm(page, anEmail());
    await page.goto("/analytics");

    await expect(panel(page, "What Pro adds")).toContainText("against a goal you set");
    await expect(weeklyGoal(page)).toHaveCount(0);
  });

  test("stays readable and clearable after a downgrade", async ({ page }) => {
    const email = anEmail();
    await registerThroughTheForm(page, email);
    await seedAnalytics(email, { goal: { target: 8, applied: 9 } });
    await page.goto("/analytics");

    const goal = weeklyGoal(page);
    await expect(goal).toContainText("9 of 8");
    await expect(goal).toContainText("goal met");
    await expect(goal.getByRole("button", { name: "Change goal" })).toHaveCount(0);

    // Setting one again is paid, so there would be no undoing it.
    await goal.getByRole("button", { name: "Clear goal" }).click();
    const question = page.getByRole("dialog");
    await expect(question).toContainText("Setting one again is part of Pro");
    await question.getByRole("button", { name: "Clear goal" }).click();

    await expect(goal).toHaveCount(0);
    await expect(panel(page, "What Pro adds")).toContainText("against a goal you set");
    await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
  });

  test("keeps what was typed when it could not be saved", async ({ page }) => {
    const email = await openAsPro(page);
    await failCalls(email, ["set-goal"]);

    const goal = weeklyGoal(page);
    await goal.getByRole("button", { name: "Set a goal" }).click();
    await goal.getByLabel("Applications a week").fill("8");
    await goal.getByRole("button", { name: "Save goal" }).click();

    await expect(goal).toContainText("That goal was not saved.");
    await expect(goal.getByLabel("Applications a week")).toHaveValue("8");
  });

  test("is drawn from the week it was set, and not before", async ({ page }) => {
    const email = await openAsPro(page, {
      goal: { target: 8, applied: 5, targetSince: monday(2) },
    });
    const trend = panel(page, "Applications a week");
    const line = trend.locator(".recharts-reference-line line");
    const dots = trend.locator(".recharts-line-dot");
    await expect(dots).toHaveCount(6);

    const startsAt = async () => Number(await line.getAttribute("x1"));
    const dotAt = async (index: number) => Number(await dots.nth(index).getAttribute("cx"));
    expect(Math.abs((await startsAt()) - (await dotAt(3)))).toBeLessThan(1);
    await expect(trend).toContainText("The goal line starts in the week you set it.");

    // Set long before the line begins, it runs the whole way and needs no note.
    await seedAnalytics(email, {
      insights: INSIGHTS,
      goal: { target: 8, applied: 5, targetSince: monday(40) },
    });
    await page.reload();
    await expect(dots).toHaveCount(6);
    expect(Math.abs((await startsAt()) - (await dotAt(0)))).toBeLessThan(1);
    await expect(trend).not.toContainText("The goal line starts");
  });

  test("is drawn against every campaign and never against one", async ({ page }) => {
    const email = await openAsPro(page, { goal: { target: 8, applied: 5 } });
    const second = await seedCampaign(email, "Contracting");
    await seedApplications(email, [{ campaignId: second }]);

    const trend = panel(page, "Applications a week");
    await expect(trend.locator(".recharts-reference-line")).toHaveCount(1);

    await page.goto(`/analytics?campaignId=${second}`);
    await expect(trend).toContainText(
      "Your weekly goal covers all campaigns, so this chart leaves it out.",
    );
    await expect(trend.locator(".recharts-line-dot")).toHaveCount(6);
    await expect(trend.locator(".recharts-reference-line")).toHaveCount(0);
    await expect(weeklyGoal(page)).toContainText("5 of 8");
  });
});

test.describe("reading order", () => {
  test("starts with the answer, and ends with what it was made from", async ({ page }) => {
    await openAsPro(page, { goal: { target: 8, applied: 5 } });

    await expect(panelTitles(page)).toHaveText([
      "How far applications got",
      "Where applications are now",
      "Replies",
      "Applications a week",
      "Where you found them",
      "Work mode",
      "Custom field",
    ]);

    // On the first screen, and before any figure.
    const sentence = page.getByText("Interview is where the search stalls");
    const box = await sentence.boundingBox();
    expect(box!.y + box!.height).toBeLessThan(360);
  });

  test("starts a free account with its own figures", async ({ page }) => {
    const email = anEmail();
    await registerThroughTheForm(page, email);
    await seedApplications(email, [{}]);
    await page.goto("/analytics");

    await expect(panelTitles(page)).toHaveText(["Where applications are now", "What Pro adds"]);
  });

  test("keeps the goal when the chart it sits in could not be read", async ({ page }) => {
    const email = await openAsPro(page, { goal: { target: 8, applied: 3 } });
    await failCalls(email, ["analytics-insights"]);
    await page.reload();

    await expect(panelTitles(page)).toHaveText([
      "How far applications got",
      "Where applications are now",
      "Weekly goal",
      "Custom field",
    ]);
    await expect(weeklyGoal(page)).toContainText("3 of 8");
  });
});

test.describe("the way to the applications behind a figure", () => {
  const SEARCH = [
    { role: "Waiting", stage: "Applied" },
    { role: "Screened", stage: "Screening" },
    { role: "Refused early", stage: "Rejected", closedFrom: "Applied" },
    { role: "Refused late", stage: "Rejected", closedFrom: "Interview" },
    { role: "Silent late", stage: "Ghosted", closedFrom: "Interview" },
  ];

  async function rolesListed(page: Page): Promise<string[]> {
    const table = page.getByRole("table", { name: "Applications" });
    await expect(table).toBeVisible();
    const roles = SEARCH.map(({ role }) => role);
    const text = await table.innerText();
    return roles.filter((role) => text.includes(role));
  }

  test("leads from the stall to the ones that stopped there", async ({ page }) => {
    const email = await openAsPro(page);
    await seedApplications(email, SEARCH);
    await page.reload();

    await page.getByRole("link", { name: "See the 4 that stopped" }).click();
    await expect(page).toHaveURL(/\/applications\?/);
    expect(await rolesListed(page)).toEqual(["Refused late", "Silent late"]);
  });

  test("leads from the ones waiting and from how they ended", async ({ page }) => {
    const email = await openAsPro(page);
    await seedApplications(email, SEARCH);
    await page.reload();

    const applied = panel(page, "How far applications got")
      .getByRole("listitem")
      .filter({ hasText: /^Applied/ });
    await applied.getByRole("link", { name: /^7 still waiting/ }).click();
    expect(await rolesListed(page)).toEqual(["Waiting"]);

    await page.goBack();
    await applied.getByRole("link", { name: /^Rejected/ }).click();
    expect(await rolesListed(page)).toEqual(["Refused early"]);
  });

  test("leads from a stage, and from all the open and all the closed", async ({ page }) => {
    const email = anEmail();
    await registerThroughTheForm(page, email);
    await seedApplications(email, SEARCH);
    await page.goto("/analytics");

    const now = panel(page, "Where applications are now");
    await now.getByRole("link", { name: "2 open" }).click();
    expect(await rolesListed(page)).toEqual(["Waiting", "Screened"]);

    await page.goBack();
    await now.getByRole("link", { name: "3 closed" }).click();
    expect(await rolesListed(page)).toEqual(["Refused early", "Refused late", "Silent late"]);

    await page.goBack();
    await now.getByRole("link", { name: /^Ghosted/ }).click();
    expect(await rolesListed(page)).toEqual(["Silent late"]);

    // Nothing is at Offer, so there is nowhere for its name to lead.
    await page.goBack();
    await expect(now.getByText("Offer", { exact: true }).first()).toBeVisible();
    await expect(now.getByRole("link", { name: /^Offer/ })).toHaveCount(0);
  });

  test("keeps to the campaign it was read in, and says which that is", async ({ page }) => {
    const email = await openAsPro(page, { goal: { target: 8, applied: 5 } });
    const second = await seedCampaign(email, "Contracting");
    await seedApplications(email, [
      ...SEARCH,
      { role: "Contract refused", stage: "Rejected", closedFrom: "Applied", campaignId: second },
    ]);
    await page.goto(`/analytics?campaignId=${second}`);

    await expect(page.getByText(/^Contracting: 20 applications since /)).toBeVisible();
    for (const title of [
      "How far applications got",
      "Where applications are now",
      "Where you found them",
    ]) {
      await expect(panel(page, title)).toContainText("Contracting");
    }
    // The goal is the account's, whichever campaign is being read.
    await expect(weeklyGoal(page)).toContainText("in all campaigns");

    await panel(page, "Where applications are now").getByRole("link", { name: "1 closed" }).click();
    await expect(page).toHaveURL(new RegExp(`campaignId=${second}`));
    await expect(page.getByRole("table", { name: "Applications" })).toContainText(
      "Contract refused",
    );
  });
});

test.describe("a search too short to measure", () => {
  const SHORT = {
    firstApplied: FIRST_APPLIED,
    stages: [
      { stage: "Applied", reached: 5, wentFurther: 0, stillThere: 5, ended: [] },
      { stage: "Screening", reached: 0, wentFurther: 0, stillThere: 0, ended: [] },
      { stage: "Interview", reached: 0, wentFurther: 0, stillThere: 0, ended: [] },
      { stage: "Offer", reached: 0, wentFurther: 0, stillThere: 0, ended: [] },
    ],
    funnel: { total: 5, responded: 0, reachedScreening: 0, reachedInterview: 0, reachedOffer: 0 },
    rates: { response: 0, interview: 0, offer: 0 },
    timing: {
      medianDaysToFirstResponse: null,
      firstResponseSamples: 0,
      medianDaysToOffer: null,
      offerSamples: 0,
      timeInStage: [],
    },
    trend: [{ weekStarting: monday(0), count: 5 }],
    breakdowns: {
      source: [{ value: null, count: 5, responded: 0 }],
      workMode: [{ value: null, count: 5, responded: 0 }],
    },
  };

  test("is not told that none of it worked", async ({ page }) => {
    const email = await openAsPro(page, { insights: SHORT });

    await expect(panel(page, "Replies")).toContainText("Got a replyNone yet5 still waiting");
    await expect(page.getByRole("main")).not.toContainText("%");

    // Two of five is two of five, and not 40%.
    await seedAnalytics(email, {
      insights: { ...SHORT, funnel: { ...SHORT.funnel, responded: 2 } },
    });
    await page.reload();
    await expect(panel(page, "Replies")).toContainText("Got a reply2 of 5");
    await expect(page.getByRole("main")).not.toContainText("%");
  });

  test("is not given a typical time from a handful", async ({ page }) => {
    const four = { medianDaysToFirstResponse: 9, firstResponseSamples: 4 };
    await openAsPro(page, {
      insights: {
        ...INSIGHTS,
        timing: {
          ...INSIGHTS.timing,
          ...four,
          timeInStage: [{ stage: "Applied", medianDays: 9, samples: 4 }],
        },
      },
    });

    await expect(panel(page, "Replies")).toContainText(
      "To a first replyNot enough datafrom 4 applications",
    );
    await expect(panel(page, "How far applications got")).not.toContainText("Usually");
  });
});

test.describe("on a slow connection", () => {
  const SLOW = { mode: "slow", times: 200 } as const;

  test("says that it is loading, and shows each part as it arrives", async ({ page }) => {
    const email = await openAsPro(page);
    // From another screen, which is when there is a wait to fill. On a first load the
    // header waits for the same slow reads, and nothing at all is sent before them. The
    // loading screen is fetched ahead, by the link to it, so that has to be done.
    await page.goto("/settings");
    await page.waitForLoadState("networkidle");
    await setOutage(email, SLOW);
    await page
      .getByRole("navigation", { name: "Primary" })
      .getByRole("link", { name: "Analytics" })
      .click();

    const main = page.getByRole("main");
    await expect(main.getByRole("status").first()).toHaveText("Loading your analytics…");
    await expect(main.getByRole("heading", { level: 1 })).toHaveText("Analytics");

    // The figures a free account gets too do not wait for the ones behind the plan.
    const now = panel(page, "Where applications are now");
    const answer = page.getByText("Interview is where the search stalls");
    await expect(now).toContainText("1 open", { timeout: 15_000 });
    await expect(answer).toHaveCount(0);
    const before = await now.boundingBox();

    // And nothing moves when the rest comes in above it.
    await expect(answer).toBeVisible({ timeout: 15_000 });
    const after = await now.boundingBox();
    expect(Math.abs(after!.y - before!.y)).toBeLessThanOrEqual(8);
  });

  test("does not pass one campaign's figures off as another's", async ({ page }) => {
    const email = await openAsPro(page);
    await seedCampaign(email, "Contracting");
    await page.reload();
    await setOutage(email, SLOW);

    await page.getByLabel("Campaign").selectOption({ label: "Contracting" });

    // The old figures as old, or the loading screen where Next has it at hand.
    const main = page.getByRole("main");
    await expect(
      main.locator("[aria-busy=true]").or(main.getByText("Loading your analytics…")).first(),
    ).toBeAttached();
    await expect(main).toContainText("Nothing in Contracting yet", { timeout: 20_000 });
    await expect(main.locator("[aria-busy=true]")).toHaveCount(0);
  });
});

test.describe("when reads fail", () => {
  const ALL = ["analytics-overview", "analytics-insights", "analytics-goal"];

  test("says it once when it is all of them", async ({ page }) => {
    const email = await openAsPro(page);
    await failCalls(email, ALL);
    await page.reload();

    const main = page.getByRole("main");
    await expect(main).toContainText(
      "Your analytics could not be loaded. Nothing you recorded has changed.",
    );
    await expect(main.getByRole("button", { name: "Try again" })).toHaveCount(1);
    await expect(main).not.toContainText("up to date");
  });

  test("does not claim the rest is up to date when it is not", async ({ page }) => {
    const email = await openAsPro(page);
    await failCalls(email, ["analytics-overview", "analytics-insights"]);
    await page.reload();

    const main = page.getByRole("main");
    await expect(main.getByRole("button", { name: "Try again" })).toHaveCount(2);
    await expect(main).not.toContainText("up to date");
  });

  test("keeps its place for a keyboard, whether trying again works or not", async ({ page }) => {
    const email = await openAsPro(page);
    await failCalls(email, ["analytics-overview"]);
    await page.reload();

    const now = panel(page, "Where applications are now");
    const retry = now.getByRole("button", { name: "Try again" });
    await expect(async () => {
      await retry.focus();
      await page.keyboard.press("Enter");
      await expect(now.getByRole("status")).toHaveText("Still could not be loaded.", {
        timeout: 2_000,
      });
    }).toPass();
    await expect(retry).toBeFocused();

    await failCalls(email, []);
    await page.keyboard.press("Enter");
    await expect(now).toContainText("1 open");
    await expect(now.getByRole("heading", { level: 2 })).toBeFocused();
  });

  test("says why the goal is not in the chart", async ({ page }) => {
    const email = await openAsPro(page, { goal: { target: 8, applied: 5 } });
    await failCalls(email, ["analytics-goal"]);
    await page.reload();

    await expect(weeklyGoal(page)).toContainText(
      "Your weekly goal could not be loaded, so it is not in the chart.",
    );
  });
});

test.describe("the goal on a keyboard", () => {
  test("keeps focus where the work is, and says what happened", async ({ page }) => {
    await openAsPro(page);
    const goal = weeklyGoal(page);
    const field = goal.getByLabel("Applications a week");
    const status = goal.getByRole("status").first();

    await expect(async () => {
      await goal.getByRole("button", { name: "Set a goal" }).focus();
      await page.keyboard.press("Enter");
      await expect(field).toBeFocused({ timeout: 1_000 });
    }).toPass();
    await expect(goal).toContainText("From 1 to 100.");

    // Escape is Cancel.
    await page.keyboard.press("Escape");
    await expect(goal.getByRole("button", { name: "Set a goal" })).toBeFocused();

    // Refused by the API, whose answer is about the field.
    await page.keyboard.press("Enter");
    await field.fill("5000");
    await goal.getByRole("button", { name: "Save goal" }).focus();
    await page.keyboard.press("Enter");
    await expect(field).toBeFocused();
    await expect(status).toHaveText("Choose a number from 1 to 100.");

    await field.fill("7");
    await page.keyboard.press("Enter");
    await expect(goal).toContainText("0 of 7");
    await expect(goal.getByRole("button", { name: "Change goal" })).toBeFocused();
    await expect(status).toHaveText("Goal saved: 7 a week.");

    // What is there is ready to be typed over.
    await page.keyboard.press("Enter");
    await expect(field).toBeFocused();
    await page.keyboard.type("9");
    await expect(field).toHaveValue("9");
    await page.keyboard.press("Escape");

    await goal.getByRole("button", { name: "Clear goal" }).focus();
    await page.keyboard.press("Enter");
    await expect(goal.getByRole("button", { name: "Set a goal" })).toBeFocused();
    await expect(page.getByText("Weekly goal cleared.")).toBeVisible();

    await page.getByRole("button", { name: /^Undo/ }).click();
    await expect(goal).toContainText("0 of 7");
  });

  test("can be read while it is being refused", async ({ page }) => {
    await openAsPro(page);
    const goal = weeklyGoal(page);

    await goal.getByRole("button", { name: "Set a goal" }).click();
    await goal.getByLabel("Applications a week").fill("0");
    await goal.getByRole("button", { name: "Save goal" }).click();
    await expect(goal).toContainText("Choose a number from 1 to 100.");

    const results = await new AxeBuilder({ page }).withRules(["color-contrast"]).analyze();
    expect(results.violations.flatMap(({ nodes }) => nodes.map(({ html }) => html))).toEqual([]);
  });
});

test.describe("in words", () => {
  test("every table says whose it is, and how to put it away", async ({ page }) => {
    await openAsPro(page);

    const toggles = page.getByRole("main").locator("summary");
    const names = await toggles.allInnerTexts();
    expect(new Set(names).size, names.join(" | ")).toBe(names.length);

    const now = panel(page, "Where applications are now").locator("summary");
    await expect(now).toContainText("Show as a table");
    await now.click();
    await expect(now.getByText("Hide the table")).toBeVisible();
    await expect(now.getByText("Show as a table")).toBeHidden();
  });

  test("the weekly chart says what its dates are, and its table has the empty weeks", async ({
    page,
  }) => {
    await openAsPro(page, { goal: { target: 8, applied: 5 } });
    const trend = panel(page, "Applications a week");

    await expect(trend).toContainText("Each date is the Monday the week began.");
    // The most, this week and the goal, for whoever cannot see the line.
    await expect(trend.locator("div[role=img]")).toHaveAccessibleName(
      /^20 applications sent over 6 weeks, most in the week of .+ with 8\. This week so far: 5\. Weekly goal: 8\.$/,
    );

    await trend.locator("summary").click();
    await expect(trend.getByRole("row")).toHaveCount(1 + 6);

    // First and last, whatever there is room for between them.
    const dates = trend.locator(".recharts-cartesian-axis-tick-value");
    await expect(dates.first()).toHaveText(dayAndMonth(monday(5)));
    await expect(dates.last()).toHaveText(dayAndMonth(monday(0)));
  });

  test("a week that is not over does not look like one that went badly", async ({ page }) => {
    const email = await openAsPro(page);
    const trend = panel(page, "Applications a week");
    await expect(trend.locator(".recharts-line-dot")).toHaveCount(6);

    await expect(trend.locator("[data-point=unfinished]")).toHaveCount(1);
    await expect(trend.locator(".recharts-line.unfinished path")).toHaveCount(1);

    // Without the goal nobody knows which week it is, and every point is drawn alike.
    await failCalls(email, ["analytics-goal"]);
    await page.reload();
    await expect(trend.locator(".recharts-line-dot").first()).toBeVisible();
    await expect(trend.locator("[data-point=unfinished]")).toHaveCount(0);
    await expect(trend).not.toContainText("hollow");
  });

  test("its table starts with this week, and keeps a long history back", async ({ page }) => {
    await openAsPro(page, {
      insights: {
        ...INSIGHTS,
        trend: Array.from({ length: 40 }, (_, index) => ({
          weekStarting: monday(39 - index),
          count: index + 1,
        })),
      },
    });
    const trend = panel(page, "Applications a week");

    await trend.locator("summary").first().click();
    const rows = trend.getByRole("row");
    const countIn = (row: number) => rows.nth(row).getByRole("cell");
    await expect(rows).toHaveCount(1 + 26);
    await expect(countIn(1)).toHaveText("40");
    await expect(countIn(26)).toHaveText("15");

    await trend.getByText("Show 14 earlier weeks").click();
    await expect(rows).toHaveCount(1 + 26 + 1 + 14);
    await expect(countIn(28)).toHaveText("14");
    await expect(countIn(41)).toHaveText("1");
  });

  test("a point says which week it is", async ({ page }) => {
    await openAsPro(page);
    const dot = panel(page, "Applications a week").locator(".recharts-line-dot").nth(2);
    await dot.scrollIntoViewIfNeeded();
    await dot.hover({ force: true });

    await expect(page.locator(".recharts-tooltip-wrapper")).toHaveText(
      `Week of ${dayAndMonth(monday(3))}: 7 applications`,
    );
  });

  test("skipping a stage is only brought up where it happened", async ({ page }) => {
    const email = await openAsPro(page);
    const progress = panel(page, "How far applications got");
    await expect(progress).toContainText("Some applications skipped a stage");

    const stages = INSIGHTS.stages.map((stage) =>
      stage.stage === "Screening" ? { ...stage, reached: 6, wentFurther: 6 } : stage,
    );
    await seedAnalytics(email, { insights: { ...INSIGHTS, stages } });
    await page.reload();
    await expect(progress).toContainText("Percentages are of everything you applied to.");
    await expect(progress).not.toContainText("skipped a stage");
  });

  function dayAndMonth(date: string): string {
    return new Intl.DateTimeFormat("en-GB", {
      timeZone: "UTC",
      day: "numeric",
      month: "short",
    }).format(new Date(`${date}T00:00:00Z`));
  }
});

test.describe("with little room", () => {
  const LONG = "Referral from a former colleague at Northbeam";
  /** Two figures in most weeks, which is what has no room to stand side by side. */
  const BUSY = {
    ...INSIGHTS,
    trend: Array.from({ length: 26 }, (_, week) => ({
      weekStarting: monday(25 - week),
      count: 10 + ((week * 7) % 9),
    })),
    breakdowns: {
      source: [
        { value: "LinkedIn", count: 11, responded: 5 },
        { value: LONG, count: 8, responded: 4 },
        { value: null, count: 1, responded: 0 },
      ],
      workMode: [{ value: "Remote", count: 20, responded: 9 }],
    },
  };

  /** The longest bar of a chart, as a part of the room its panel has. */
  async function longestBar(page: Page, title: string): Promise<number> {
    // Each chart is drawn when it is ready, and not with the others.
    await expect(panel(page, title).locator("[data-part]").first()).toBeVisible();

    return panel(page, title).evaluate((section) => {
      const room = section.lastElementChild!.getBoundingClientRect().width;
      const rows = new Map<number, [number, number]>();
      for (const part of section.querySelectorAll("[data-part]")) {
        const { top, left, right } = part.getBoundingClientRect();
        const [from, to] = rows.get(Math.round(top / 8)) ?? [left, right];
        rows.set(Math.round(top / 8), [Math.min(from, left), Math.max(to, right)]);
      }
      return Math.max(...[...rows.values()].map(([from, to]) => to - from)) / room;
    });
  }

  for (const width of [390, 320]) {
    test.describe(`at ${String(width)}px`, () => {
      test.use({ viewport: { width, height: 800 } });

      test("bars have the whole width, and names are not cut", async ({ page }) => {
        await openAsPro(page, { insights: BUSY });
        for (const title of ["How far applications got", "Where you found them", "Work mode"]) {
          expect(await longestBar(page, title), title).toBeGreaterThan(0.9);
        }

        const name = panel(page, "Where you found them").getByText(LONG).first();
        expect(await name.evaluate((text) => text.scrollHeight <= text.clientHeight + 1)).toBe(
          true,
        );
      });

      test("no weekly figure is printed over another", async ({ page }) => {
        await openAsPro(page, { insights: BUSY });
        const trend = panel(page, "Applications a week");
        await expect(trend.locator(".recharts-line-dot").first()).toBeVisible();

        const collisions = await trend.evaluate((section) => {
          const boxes = [...section.querySelectorAll(".recharts-label-list text")].map((text) =>
            text.getBoundingClientRect(),
          );
          return boxes.flatMap((a, index) =>
            boxes
              .slice(index + 1)
              .filter(
                (b) =>
                  Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0.5 &&
                  Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 0.5,
              ),
          ).length;
        });
        expect(collisions).toBe(0);
        await expect(trend).toContainText("On a narrow screen only the latest weeks are drawn.");
      });

      test("nothing runs off the side, at twice the text size as well", async ({ page }) => {
        await openWithPicker(page);
        const fits = () =>
          page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
        expect(await fits()).toBe(true);

        const picker = await panel(page, "Custom field").getByLabel("Field").boundingBox();
        const room = await panel(page, "Custom field").boundingBox();
        expect(picker!.x + picker!.width).toBeLessThanOrEqual(room!.x + room!.width);

        const figure = panel(page, "Applications a week").locator(
          ".recharts-label-list text, .recharts-cartesian-axis-tick-value",
        );
        const sizeOf = () =>
          figure.first().evaluate((text) => parseFloat(getComputedStyle(text).fontSize));
        const before = await sizeOf();
        await page.evaluate(() => {
          document.documentElement.style.fontSize = "200%";
        });
        await expect.poll(sizeOf).toBe(before * 2);
        expect(await fits()).toBe(true);
      });
    });
  }

  async function openWithPicker(page: Page): Promise<void> {
    const id = "55555555-5555-4555-8555-555555555555";
    const email = await openAsPro(page, {
      insights: BUSY,
      goal: { target: 8, applied: 5 },
      charts: [
        {
          definitionId: id,
          label: "How many days in the office",
          type: "SingleSelect",
          applications: 20,
          categories: [{ value: "Two days", count: 12 }],
          numbers: null,
          periods: null,
        },
      ],
    });
    await seedCustomFields(email, [
      {
        id,
        label: "How many days in the office",
        type: "SingleSelect",
        options: ["Two days"],
      },
    ]);
    await page.reload();
    await expect(panel(page, "Custom field").getByLabel("Field")).toBeVisible();
    await expect(panel(page, "Applications a week").locator("svg text").first()).toBeVisible();
  }
});

test.describe("where the colours are not ours", () => {
  test("the charts can be read in a high contrast theme of the other lightness", async ({
    page,
  }) => {
    await openAsPro(page);
    await page.emulateMedia({ forcedColors: "active", colorScheme: "light" });
    await expect(
      panel(page, "Applications a week").locator(".recharts-label-list text").first(),
    ).toBeVisible();

    const unreadable = await page.getByRole("main").evaluate((main) => {
      const probe = document.createElement("i");
      probe.style.color = "CanvasText";
      main.append(probe);
      const text = getComputedStyle(probe).color;
      probe.remove();

      // Painted over by its own outline, text is no more there than in the wrong colour.
      const isOutlined = (label: Element) =>
        getComputedStyle(label).stroke !== "none" &&
        !getComputedStyle(label).paintOrder.startsWith("stroke");

      return [...main.querySelectorAll("svg text")]
        .filter((label) => getComputedStyle(label).fill !== text || isOutlined(label))
        .map((label) => label.textContent);
    });
    expect(unreadable).toEqual([]);
  });

  test("the page prints dark on white, without what can only be pressed", async ({ page }) => {
    await openAsPro(page);
    await page.emulateMedia({ media: "print" });

    const printed = await page.evaluate(() => {
      const style = getComputedStyle(document.documentElement);
      const light = document.createElement("canvas").getContext("2d")!;
      const lightnessOf = (token: string) => {
        light.fillStyle = style.getPropertyValue(token).trim();
        light.fillRect(0, 0, 1, 1);
        return light.getImageData(0, 0, 1, 1).data[0]!;
      };
      return { text: lightnessOf("--foreground"), ground: lightnessOf("--card") };
    });
    expect(printed.text).toBeLessThan(80);
    expect(printed.ground).toBe(255);

    await expect(page.getByRole("banner")).toBeHidden();
    await expect(page.getByRole("main").getByRole("button")).toHaveCount(0);
  });
});

test.describe("the custom-field chart", () => {
  const REMOTE = "11111111-1111-4111-8111-111111111111";
  const SALARY = "22222222-2222-4222-8222-222222222222";
  const chart = (definitionId: string, label: string, rest: Record<string, unknown>) => ({
    definitionId,
    label,
    applications: 4,
    categories: null,
    numbers: null,
    periods: null,
    ...rest,
  });

  async function openWithFields(page: Page): Promise<string> {
    const email = await openAsPro(page, {
      charts: [
        chart(REMOTE, "Remote policy", {
          type: "SingleSelect",
          categories: [
            { value: "Two days", count: 1 },
            { value: null, count: 3 },
          ],
        }),
        chart(SALARY, "Salary asked", { type: "Number" }),
      ],
    });
    await seedCustomFields(email, [
      { id: "33333333-3333-4333-8333-333333333333", label: "Recruiter note", type: "Text" },
      { id: REMOTE, label: "Remote policy", type: "SingleSelect", options: ["Two days"] },
      { id: SALARY, label: "Salary asked", type: "Number", isArchived: true },
    ]);
    await page.reload();

    return email;
  }

  test("starts on the first field that has one and keeps the choice in the URL", async ({
    page,
  }) => {
    await openWithFields(page);
    const field = panel(page, "Custom field");

    await expect(field).toContainText("1 of 4 applications answered.");
    await expect(field.getByRole("option")).toHaveText([
      "Remote policy",
      "Salary asked (archived)",
    ]);

    await field.getByLabel("Field").selectOption(SALARY);
    await expect(page).toHaveURL(new RegExp(`field=${SALARY}`));
    await expect(field).toContainText("None of 4 applications has an answer for this.");

    await page.reload();
    await expect(field.getByLabel("Field")).toHaveValue(SALARY);
  });

  test("does not let the ones without an answer be the longest bar", async ({ page }) => {
    await openWithFields(page);
    const field = panel(page, "Custom field");

    await expect(field.getByRole("definition")).toHaveText(["1"]);
    await expect(field).toContainText("1 of 4 applications answered.");
    await field.locator("summary").click();
    await expect(field.getByRole("row", { name: "Not answered 3" })).toBeVisible();
  });

  test("says what a number field comes to without statistics", async ({ page }) => {
    const figures = (answered: number) => ({
      charts: [
        chart(SALARY, "Salary asked", {
          type: "Number",
          numbers: {
            answered,
            minimum: 38000,
            lowerQuartile: 46500,
            median: 54000,
            upperQuartile: 61250,
            maximum: 82000,
          },
        }),
      ],
    });
    const email = await openAsPro(page, figures(34));
    await seedCustomFields(email, [{ id: SALARY, label: "Salary asked", type: "Number" }]);
    await page.reload();

    const field = panel(page, "Custom field");
    await expect(field).toContainText("The middle54,000");
    await expect(field).toContainText("Half are between46,500 and 61,250");
    await expect(field).toContainText("Lowest and highest38,000 and 82,000");

    await seedAnalytics(email, { insights: INSIGHTS, ...figures(3) });
    await page.reload();
    await expect(field).toContainText("Lowest and highest38,000 and 82,000");
    await expect(field).not.toContainText("The middle");
  });

  test("leads to where a field is made, when there is none to chart", async ({ page }) => {
    await openAsPro(page);

    const field = panel(page, "Custom field");
    await expect(field).toContainText("You have no select, number or date fields yet.");
    await field.getByRole("link", { name: "Add a custom field" }).click();
    await expect(page).toHaveURL(/\/settings\/custom-fields$/);
  });

  test("shows a choice at once and the old chart as old, until the new one is here", async ({
    page,
  }) => {
    const email = await openWithFields(page);
    const field = panel(page, "Custom field");
    await expect(field.locator("svg.recharts-surface")).toBeVisible();
    await setOutage(email, { mode: "slow", times: 200 });

    await field.getByLabel("Field").selectOption(SALARY);
    await expect(field.locator("[aria-busy=true]")).toHaveCount(1);
    await expect(field.getByLabel("Field")).toHaveValue(SALARY);
    await expect(field.getByRole("status")).toHaveText("Loading Salary asked (archived)…");

    await expect(field.locator("[aria-busy=true]")).toHaveCount(0, { timeout: 20_000 });
    await expect(field).toContainText("None of 4 applications has an answer for this.");
    await expect(field.getByRole("status")).toHaveText("Showing Salary asked (archived).");
  });

  test("asks once for a choice that passed through others", async ({ page }) => {
    const email = await openWithFields(page);
    const picker = panel(page, "Custom field").getByLabel("Field");
    await expect(picker).toHaveValue(REMOTE);
    const asked = async () =>
      (await analyticsRequests(email)).filter((path) => path.startsWith("custom-fields/")).length;
    const before = await asked();

    // As far apart as somebody holding an arrow key down makes them.
    await picker.evaluate(
      async (select: HTMLSelectElement, choices) => {
        for (const choice of choices) {
          select.value = choice;
          select.dispatchEvent(new Event("change", { bubbles: true }));
          await new Promise((resolve) => setTimeout(resolve, 100));
        }
      },
      [SALARY, REMOTE, SALARY],
    );
    await expect(panel(page, "Custom field")).toContainText("None of 4 applications");
    expect((await asked()) - before).toBe(1);
  });

  test("is unavailable by name, never empty, and alone in it", async ({ page }) => {
    const email = await openWithFields(page);
    await failCalls(email, ["analytics-chart"]);
    await page.reload();

    await expect(panel(page, "Custom field")).toContainText("This chart could not be loaded");
    await expect(panel(page, "How far applications got")).toContainText("5 (25%)");
  });

  test("survives a link to a field that is gone", async ({ page }) => {
    await openWithFields(page);
    await page.goto("/analytics?field=44444444-4444-4444-8444-444444444444");

    const field = panel(page, "Custom field");
    await expect(field).toContainText("That field cannot be charted.");
    await field.getByLabel("Field").selectOption(REMOTE);
    await expect(field.locator("svg.recharts-surface")).toBeVisible();
  });
});

test.describe("accessibility", () => {
  const FIELD = "55555555-5555-4555-8555-555555555555";
  const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

  async function violations(page: Page) {
    const results = await new AxeBuilder({ page }).withTags(WCAG).analyze();
    return results.violations.map(({ id, nodes }) => `${id}: ${nodes[0]?.html ?? ""}`);
  }

  for (const theme of ["dark", "light"] as const) {
    test(`has no violations in ${theme}, drawn, locked or empty`, async ({ page }) => {
      await applyTheme(page, theme);
      const email = anEmail();
      await registerThroughTheForm(page, email);

      await page.goto("/analytics");
      await expectTheme(page, theme);
      await expect(page.getByRole("main")).toContainText("Nothing to measure yet");
      expect(await violations(page), "empty and locked").toEqual([]);

      await seedPlan(email, "Pro");
      await seedApplications(email, [{ stage: "Applied" }, { stage: "Ghosted" }]);
      await seedCustomFields(email, [{ id: FIELD, label: "Started", type: "Date" }]);
      await seedAnalytics(email, {
        insights: INSIGHTS,
        goal: { target: 8, applied: 5 },
        charts: [
          {
            definitionId: FIELD,
            label: "Started",
            type: "Date",
            applications: 4,
            categories: null,
            numbers: null,
            periods: [
              { periodStart: "2026-05-01", count: 1 },
              { periodStart: "2026-08-01", count: 2 },
            ],
          },
        ],
      });
      await page.reload();
      await expect(page.locator("svg.recharts-surface")).toHaveCount(7);

      // Opened, because a closed table is not in the tree to be judged.
      for (const toggle of await page.getByText("Show as a table").all()) await toggle.click();
      expect(await violations(page), "drawn").toEqual([]);
    });
  }
});

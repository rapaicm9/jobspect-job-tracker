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
    await expect(charts.locator(".recharts-bar-rectangle path")).toHaveCount(3);

    // A stage with nothing in it still says so. Five of the eight here.
    await expect(charts.locator(".recharts-label-list text", { hasText: /^0$/ })).toHaveCount(5);

    expect(await violations()).toHaveLength(shell.length);
    expect(errors).toEqual([]);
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
  test("says nothing is recorded rather than drawing zeros", async ({ page }) => {
    await registerThroughTheForm(page, anEmail());
    await page.goto("/analytics");

    await expect(panel(page, "Where applications are now")).toContainText("Nothing recorded yet.");
    await expect(page.locator("svg.recharts-surface")).toHaveCount(0);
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

    const locked = panel(page, "Insights");
    await expect(locked).toContainText("Part of Pro.");
    await expect(locked).toContainText("Response, interview and offer rates");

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
    await expect(progress.locator("svg.recharts-surface")).toContainText("5 (25%)");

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

    const chart = panel(page, "Source").locator("svg.recharts-surface");
    await expect(chart).toContainText("8 sent, 5 replied");
    await expect(chart).toContainText("12 sent, 4 replied");
    await expect(chart).toContainText("Not recorded");
  });

  test("draw a line with its gaps filled, or no line at all", async ({ page }) => {
    const email = await openAsPro(page);

    const trend = panel(page, "Applications a week");
    await expect(trend.locator(".recharts-line-dot")).toHaveCount(6);
    await expect(trend).toContainText("The last point is this week");

    await seedAnalytics(email, { insights: { ...INSIGHTS, trend: INSIGHTS.trend.slice(-1) } });
    await page.reload();
    await expect(trend).toContainText("sent over 1 week, 5 of them this week");
    await expect(trend.locator("svg")).toHaveCount(0);
  });

  test("have nothing to say before anything is recorded", async ({ page }) => {
    const email = anEmail();
    await registerThroughTheForm(page, email);
    await seedPlan(email, "Pro");
    await page.goto("/analytics");

    await expect(panel(page, "Insights")).toContainText("Nothing to measure yet.");
    await expect(page.getByText("0%")).toHaveCount(0);
  });

  test("fail without taking the rest of the page down", async ({ page }) => {
    const email = await openAsPro(page, { goal: { target: 8, applied: 3 } });
    await failCalls(email, ["analytics-insights"]);
    await page.reload();

    await expect(panel(page, "Insights")).toContainText("could not be loaded");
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
    await expect(goal).toContainText("must be between 1 and 100");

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

    await expect(panel(page, "Insights")).toContainText("A weekly goal");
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

    await goal.getByRole("button", { name: "Clear goal" }).click();
    await expect(goal).toHaveCount(0);
    await expect(panel(page, "Insights")).toContainText("A weekly goal");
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
    await expect(trend).toContainText("Your weekly goal covers all campaigns");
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
      "Source",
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

    await expect(panelTitles(page)).toHaveText(["Where applications are now", "Insights"]);
  });

  test("keeps the goal when the chart it sits in could not be read", async ({ page }) => {
    const email = await openAsPro(page, { goal: { target: 8, applied: 3 } });
    await failCalls(email, ["analytics-insights"]);
    await page.reload();

    await expect(panelTitles(page)).toHaveText([
      "Where applications are now",
      "Weekly goal",
      "Insights",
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
    for (const title of ["How far applications got", "Where applications are now", "Source"]) {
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

    await expect(field.locator("svg.recharts-surface")).toContainText("Not answered");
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

  test("says what could be charted when nothing can", async ({ page }) => {
    await openAsPro(page);
    await expect(panel(page, "Custom field")).toContainText("this account has none yet");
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
      await expect(panel(page, "Where applications are now")).toContainText(
        "Nothing recorded yet.",
      );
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

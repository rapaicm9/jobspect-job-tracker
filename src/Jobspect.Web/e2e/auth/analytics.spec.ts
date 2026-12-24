import { expect, test, type Page } from "@playwright/test";

import {
  anEmail,
  failCalls,
  registerThroughTheForm,
  seedApplications,
  seedCampaign,
} from "./support";

// Figures that are absent must read as absent, one broken panel must leave the
// rest standing, and every chart has to be there without its drawing.

function panel(page: Page, name: string) {
  return page.locator("section").filter({
    has: page.getByRole("heading", { level: 2, name, exact: true }),
  });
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
    const chart = panel(page, "Overview").locator("svg.recharts-surface");
    await expect(chart).toBeVisible();

    const box = await chart.boundingBox();
    expect(box?.width).toBeGreaterThan(300);
    expect(box?.height).toBe(256);
    await expect(chart.locator(".recharts-bar-rectangle path")).toHaveCount(3);

    expect(await violations()).toHaveLength(shell.length);
    expect(errors).toEqual([]);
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

    const overview = panel(page, "Overview");
    await expect(overview.getByText("This chart could not be drawn.")).toBeVisible();
    await overview.getByText("Show as a table").click();
    await expect(overview.getByRole("row", { name: "Applied 1" })).toBeVisible();
    await expect(overview.getByRole("row", { name: "Offer 0" })).toBeVisible();
  });
});

test.describe("the overview", () => {
  test("says nothing is recorded rather than drawing zeros", async ({ page }) => {
    await registerThroughTheForm(page, anEmail());
    await page.goto("/analytics");

    await expect(panel(page, "Overview")).toContainText("Nothing recorded yet.");
    await expect(page.locator("svg.recharts-surface")).toHaveCount(0);
  });

  test("counts one campaign when one is chosen", async ({ page }) => {
    const email = anEmail();
    await registerThroughTheForm(page, email);
    const second = await seedCampaign(email, "Contracting");
    await seedApplications(email, [{}, {}, { campaignId: second }]);

    await page.goto("/analytics");
    await expect(panel(page, "Overview")).toContainText("3applied to in total");

    await page.getByLabel("Campaign").selectOption(second);
    await expect(panel(page, "Overview")).toContainText("1applied to in total");
  });

  test("says so when it could not be read", async ({ page }) => {
    const email = anEmail();
    await registerThroughTheForm(page, email);
    await failCalls(email, ["analytics-overview"]);
    await page.goto("/analytics");

    await expect(panel(page, "Overview")).toContainText("could not be loaded");
  });
});

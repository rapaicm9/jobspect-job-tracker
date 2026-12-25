import { AxeBuilder } from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import {
  anEmail,
  failStageReads,
  idempotencyKeys,
  registerThroughTheForm,
  revokeSessions,
  seedApplications,
  sessionCookie,
  setOutage,
} from "./support";

// What a reader sees when something behind the page is not working. The store of
// sessions being gone is e2e/proxy.spec.ts's, where there is none to begin with.

const ROLE = "Frontend Engineer";

async function signIn(page: Page): Promise<string> {
  const email = anEmail();
  await registerThroughTheForm(page, email);
  await seedApplications(email, [{ role: ROLE, stage: "Applied" }]);
  return email;
}

function nav(page: Page, name: string) {
  return page.getByRole("navigation", { name: "Primary" }).getByRole("link", { name });
}

test.describe("the API is down", () => {
  for (const path of ["/applications", "/board", "/settings", "/settings/plan"]) {
    test(`${path} says so inside the shell, and recovers without a reload`, async ({ page }) => {
      const email = await signIn(page);
      await setOutage(email, { mode: "down" });
      await page.goto(path);

      const retry = page.getByRole("main").getByRole("button", { name: "Try again" }).first();
      await expect(retry).toBeVisible();
      await expect(nav(page, "Board")).toBeVisible();

      // Still broken: it has to be able to fail and be tried again.
      await retry.click();
      await expect(retry).toBeEnabled();

      await page.evaluate(() => Object.assign(window, { __stayed: true }));
      await setOutage(email, null);
      await retry.click();

      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expect(retry).toHaveCount(0);
      expect(await page.evaluate(() => "__stayed" in window), "the page was not reloaded").toBe(
        true,
      );
    });
  }

  test("signing out still works", async ({ page, context }) => {
    const email = await signIn(page);
    await setOutage(email, { mode: "down" });
    await page.goto("/applications");

    await page.getByRole("button", { name: "Sign out" }).click();

    await expect(page).toHaveURL(/\/login$/);
    expect(await sessionCookie(context)).toBeUndefined();
  });

  test("the error screen has no accessibility violations", async ({ page }) => {
    const email = await signIn(page);
    await setOutage(email, { mode: "down" });
    await page.goto("/applications");
    await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();

    const { violations } = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
  });
});

test("one part that failed can be asked for again on its own", async ({ page }) => {
  const email = await signIn(page);
  await failStageReads(email, ["Offer"]);
  await page.goto("/board");
  const column = page.getByRole("region", { name: "Offer" });
  await expect(column).toContainText("could not be loaded");

  await failStageReads(email, []);
  await column.getByRole("button", { name: "Try again" }).click();

  await expect(column).toContainText("Nothing in this stage");
});

test("a slow API answers a click with the shape of the page at once", async ({ page }) => {
  const email = await signIn(page);
  await page.goto("/applications/new");
  await expect(page.getByLabel("Role")).toBeVisible();
  await setOutage(email, { mode: "slow" });

  for (const name of ["Applications", "Board", "Analytics", "Reminders", "Settings"]) {
    await nav(page, name).click();
    await expect(
      page.locator('main [data-slot="skeleton"]').first(),
      `${name} has a loading screen`,
    ).toBeVisible({ timeout: 2_000 });
  }
});

test("a write that cannot be made safely keeps the form, and its key", async ({ page }) => {
  const email = await signIn(page);
  await page.goto("/applications/new");
  await setOutage(email, { mode: "unsafe" });
  const submit = page.getByRole("main").getByRole("button", { name: "Add application" });

  await page.getByLabel("Role").fill("Platform Engineer");
  await submit.click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "could not be saved safely",
  );
  await expect(page.getByLabel("Role")).toHaveValue("Platform Engineer");

  await setOutage(email, null);
  await submit.click();
  await expect(page).toHaveURL(/\/applications$/);
  await expect(page.getByRole("link", { name: "Platform Engineer" }).first()).toBeVisible();
  // The refused attempt never reached the endpoint that records them.
  expect(await idempotencyKeys(email)).toHaveLength(1);
});

test.describe("too many requests", () => {
  test("a short wait is waited out, and nobody hears of it", async ({ page }) => {
    const email = await signIn(page);
    await page.goto("/applications/new");
    await page.getByLabel("Role").fill("Platform Engineer");
    await setOutage(email, { mode: "rate-limited", times: 1, retryAfterSeconds: 1 });

    await page.getByRole("main").getByRole("button", { name: "Add application" }).click();

    await expect(page).toHaveURL(/\/applications$/);
    await expect(page.getByRole("link", { name: "Platform Engineer" })).toHaveCount(1);
  });

  test("a long one is put to the reader", async ({ page }) => {
    const email = await signIn(page);
    await page.goto("/applications/new");
    await page.getByLabel("Role").fill("Platform Engineer");
    await setOutage(email, { mode: "rate-limited", retryAfterSeconds: 30 });

    await page.getByRole("main").getByRole("button", { name: "Add application" }).click();

    await expect(page.getByRole("main").getByRole("alert")).toContainText(
      "Try again in 30 seconds",
    );
  });
});

test("a revoked session goes to sign in, and says why", async ({ page }) => {
  const email = await signIn(page);
  await revokeSessions(email);

  await page.goto("/board");
  // The call that found out has ended the session. The next page says so.
  await page.goto("/board");

  await expect(page).toHaveURL(/\/login\?reason=/);
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
});

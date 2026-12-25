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
  tracedCalls,
} from "./support";

// What a reader sees when something behind the page is not working. The store of
// sessions being gone is e2e/proxy.spec.ts's, where there is none to begin with.

const ROLE = "Frontend Engineer";

/** For a round trip through an action or a whole render, on a machine with little to spare. */
const PATIENTLY = { timeout: 15_000 };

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
  // Each with the call its page makes first, which is the one that is dropped.
  const PAGES = [
    { path: "/applications", read: "/api/v1/billing/plan" },
    { path: "/board", read: "/api/v1/account" },
    { path: "/settings", read: "/api/v1/billing/plan" },
    { path: "/settings/plan", read: "/api/v1/billing/plan" },
  ];

  for (const { path, read } of PAGES) {
    test(`${path} says so inside the shell, and recovers without a reload`, async ({ page }) => {
      const email = await signIn(page);
      await setOutage(email, { mode: "down" });
      await page.goto(path);

      const retry = page.getByRole("main").getByRole("button", { name: "Try again" }).first();
      await expect(retry).toBeVisible();
      await expect(nav(page, "Board")).toBeVisible();

      // Still broken: it has to be able to fail and be tried again. The API has to
      // have dropped this attempt before it is mended, or on a slow machine the
      // attempt arrives afterwards and succeeds.
      const dropped = async () =>
        (await tracedCalls(email)).filter((call) => call.path === read).length;
      const before = await dropped();
      await retry.click();
      await expect.poll(dropped, PATIENTLY).toBeGreaterThan(before);
      await expect(retry).toBeVisible();

      await page.evaluate(() => Object.assign(window, { __stayed: true }));
      await setOutage(email, null);
      await retry.click();

      await expect(page.getByRole("heading", { level: 1 })).toBeVisible(PATIENTLY);
      await expect(retry).toHaveCount(0, PATIENTLY);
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

test.describe("a slow API answers a click with the shape of the page", () => {
  for (const name of ["Applications", "Board", "Analytics", "Reminders", "Settings"]) {
    test(name, async ({ page }) => {
      const email = await signIn(page);
      await page.goto("/applications/new");
      await expect(page.getByLabel("Role")).toBeVisible();
      // Past the links' own prefetching, which a reader has long been.
      await page.waitForLoadState("networkidle");
      await setOutage(email, { mode: "slow" });

      const skeleton = page.locator('main [data-slot="skeleton"]').first();
      await nav(page, name).click();
      await expect(skeleton).toBeVisible({ timeout: 2_000 });

      // And then the page itself, however long that took.
      await setOutage(email, null);
      await expect(skeleton).toHaveCount(0, PATIENTLY);
      await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
    });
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
    PATIENTLY,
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

    const answered = page.waitForResponse(
      (response) =>
        response.request().method() === "POST" && response.url().endsWith("/applications/new"),
    );
    await page.getByRole("main").getByRole("button", { name: "Add application" }).click();

    await expect(page.getByRole("main").getByRole("alert")).toContainText(
      "Try again in 30 seconds",
      PATIENTLY,
    );

    // The refusal is the whole answer. One that carried the page as well would
    // have read it from the same API, failed, and put an error where the form is.
    expect(await (await answered).headerValue("x-action-revalidated")).toBeNull();
    await expect(page.getByLabel("Role")).toHaveValue("Platform Engineer");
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

import { formatDate } from "@/lib/dates";

import type { Page } from "@playwright/test";

import { expect, test } from "./theme";

/** The script a page loads, in bytes once unpacked. */
async function scriptWeight(page: Page, route: string): Promise<number> {
  const sizes: Promise<number>[] = [];
  page.on("response", (response) => {
    if (response.url().endsWith(".js")) sizes.push(response.body().then((body) => body.length));
  });

  await page.goto(route, { waitUntil: "networkidle" });
  page.removeAllListeners("response");

  return (await Promise.all(sizes)).reduce((total, size) => total + size, 0);
}

test("the landing page loads no more script than signing in does", async ({ page, context }) => {
  // It has links where that one has a form. A component taken from a slice's
  // index brings every interactive one beside it, and nothing on screen shows it.
  const landing = await scriptWeight(page, "/");
  const signingIn = await scriptWeight(await context.newPage(), "/login");

  expect(landing).toBeGreaterThan(0);
  expect(landing).toBeLessThanOrEqual(signingIn);
});

test("the pictured reminders keep up with the calendar", async ({ page }) => {
  const inThreeDays = new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10);

  await page.goto("/");

  await expect(
    page.getByText(`Application deadline on ${formatDate(inThreeDays) ?? ""}`),
  ).toBeVisible();
});

for (const route of ["/register", "/login"]) {
  test(`${route} leads back to the landing page`, async ({ page }) => {
    await page.goto(route);

    await page.getByRole("banner").getByRole("link", { name: "Jobspect" }).click();

    await expect(page).toHaveURL("/");
  });
}

test("the header does not cover a link a keyboard goes back to", async ({ page }) => {
  await page.goto("/");
  const last = page.getByRole("main").getByRole("link", { name: "Create an account" }).last();
  await last.focus();

  await page.keyboard.press("Shift+Tab");

  const first = page.getByRole("main").getByRole("link", { name: "Create an account" }).first();
  await expect(first).toBeFocused();
  const header = await page.getByRole("banner").boundingBox();
  const link = await first.boundingBox();
  expect(link!.y).toBeGreaterThanOrEqual(header!.y + header!.height);
});

test("the pictured bars survive a high contrast theme", async ({ page }) => {
  await page.emulateMedia({ forcedColors: "active" });
  await page.goto("/");

  const picture = page.getByRole("img", { name: /^A chart of 24 applications/ });
  const [bar, ground] = await picture.evaluate((element) => [
    getComputedStyle(element.querySelector(".bg-stage-applied")!).backgroundColor,
    getComputedStyle(element).backgroundColor,
  ]);

  expect(bar).not.toBe(ground);
});

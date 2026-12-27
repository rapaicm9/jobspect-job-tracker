import { formatDate } from "@/lib/dates";

import { expect, test } from "./theme";

test("the pictured reminders keep up with the calendar", async ({ page }) => {
  const inThreeDays = new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10);

  await page.goto("/");

  await expect(
    page.getByText(`Application deadline on ${formatDate(inThreeDays) ?? ""}`),
  ).toBeVisible();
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

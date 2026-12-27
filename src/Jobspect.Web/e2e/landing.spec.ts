import { formatDate } from "@/lib/dates";

import { expect, test } from "./theme";

test("the pictured reminders are for days still to come", async ({ page }) => {
  const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);

  await page.goto("/");

  await expect(page.getByText(`Interview on ${formatDate(tomorrow) ?? ""}, 10:00`)).toBeVisible();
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

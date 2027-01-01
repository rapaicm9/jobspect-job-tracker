import { AxeBuilder } from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import {
  anEmail,
  registerThroughTheForm,
  seedApplications,
  seedCustomFields,
  seedPlan,
} from "./support";

const TEAM = "11111111-1111-4111-8111-111111111111";
const PRIORITY = "22222222-2222-4222-8222-222222222222";
const STACK = "33333333-3333-4333-8333-333333333333";

async function openTheList(page: Page, tier: "Free" | "Pro", query = ""): Promise<void> {
  const email = anEmail();
  await registerThroughTheForm(page, email);
  await seedPlan(email, tier);
  await seedCustomFields(email, [
    { id: TEAM, label: "Team", type: "SingleSelect", options: ["Platform", "Product"] },
    { id: PRIORITY, label: "Priority", type: "Number" },
    { id: STACK, label: "Stack", type: "MultiSelect", options: ["Go", "Rust"] },
  ]);
  await seedApplications(email, [
    { role: "One", customFields: { [TEAM]: "Platform", [PRIORITY]: 10, [STACK]: ["Go", "Rust"] } },
    { role: "Two", customFields: { [TEAM]: "Product", [PRIORITY]: 9 } },
    { role: "Three" },
  ]);
  await page.goto(`/applications${query}`);
}

function roles(page: Page) {
  return page.getByRole("table", { name: "Applications" }).getByRole("row").getByRole("link");
}

/** Whichever says it is on. Retried, since a click before it has hydrated is lost. */
async function openPanel(page: Page, name: "Filter" | "View"): Promise<void> {
  await expect(async () => {
    await page.getByRole("button", { name: new RegExp(`^${name}`) }).click();
    await expect(page.getByRole("dialog", { name })).toBeVisible({ timeout: 1_000 });
  }).toPass({ timeout: 15_000 });
}

test("narrows by a choice, keeps it in the URL, and clears", async ({ page }) => {
  await openTheList(page, "Pro");
  await expect(roles(page)).toHaveCount(3);

  await openPanel(page, "Filter");
  await page.getByLabel("Field", { exact: true }).selectOption({ label: "Team" });
  await page.getByLabel("Team is").selectOption("Platform");
  await expect(roles(page)).toHaveText(["One"]);

  await page.reload();
  await expect(roles(page)).toHaveText(["One"]);
  // The panel is closed, and the button that opens it says there is something in it.
  await expect(page.getByRole("button", { name: "Filter (on)" })).toBeVisible();
  await openPanel(page, "Filter");
  await expect(page.getByLabel("Team is")).toHaveValue("Platform");

  await page.getByRole("button", { name: "Clear your fields filter" }).click();
  await expect(page).toHaveURL(/\/applications$/);
  await expect(roles(page)).toHaveCount(3);
});

test("narrows by one of several choices, and by something typed", async ({ page }) => {
  await openTheList(page, "Pro");

  await openPanel(page, "Filter");
  await page.getByLabel("Field", { exact: true }).selectOption({ label: "Stack" });
  await page.getByLabel("Stack is").selectOption("Rust");
  await expect(roles(page)).toHaveText(["One"]);

  await page.getByLabel("Field", { exact: true }).selectOption({ label: "Priority" });
  await page.getByLabel("Priority is exactly").fill("9");
  await page.keyboard.press("Enter");
  await expect(roles(page)).toHaveText(["Two"]);

  // Checked where it is typed, and said there.
  const priority = page.getByLabel("Priority is exactly");
  await priority.fill("high");
  await page.getByRole("button", { name: "Apply" }).click();
  await expect(page.getByRole("dialog").getByRole("alert")).toHaveText(
    "Priority is a number. Enter one like 7.5.",
  );
  await expect(priority).toHaveAttribute("aria-invalid", "true");
  await expect(roles(page)).toHaveText(["Two"]);
  await priority.fill("10");
  await expect(page.getByRole("dialog").getByRole("alert")).toHaveCount(0);
});

test("sorts by a field, unanswered last both ways, and not by several choices", async ({
  page,
}) => {
  await openTheList(page, "Pro");
  await openPanel(page, "View");
  const sort = page.getByLabel("Sort by");
  const order = page.getByLabel("Order");
  await expect(sort.getByRole("option")).toHaveText([
    "Next date",
    "Date applied",
    "Team",
    "Priority",
  ]);

  await sort.selectOption({ label: "Priority" });
  await expect(roles(page)).toHaveText(["Two", "One", "Three"]);

  await order.selectOption({ label: "Descending" });
  await expect(roles(page)).toHaveText(["One", "Two", "Three"]);

  // Back to one of its own, which starts the way round it is wanted.
  await sort.selectOption({ label: "Date applied" });
  await expect(order).toHaveValue("desc");
  await expect(page).not.toHaveURL(/sortCustomFieldId/);
});

test("is shown to a Free account, disabled, with the reason beside it", async ({ page }) => {
  // A link from an account that has the plan still opens the list.
  await openTheList(page, "Free", `?customFieldId=${TEAM}&customFieldValue=Platform`);

  await expect(roles(page)).toHaveCount(3);
  await openPanel(page, "Filter");
  await expect(page.getByLabel("Field", { exact: true })).toBeDisabled();
  await expect(page.getByText("Filtering by your own fields is part of Pro.")).toBeVisible();
  await page.keyboard.press("Escape");

  await openPanel(page, "View");
  await expect(page.getByLabel("Sort by").getByRole("option")).toHaveCount(2);
});

test("a filter that matches nothing is not an empty account", async ({ page }) => {
  await openTheList(page, "Pro", `?customFieldId=${PRIORITY}&customFieldValue=1`);

  await expect(page.getByText("No applications match Priority: 1.")).toBeVisible();
  await openPanel(page, "Filter");
  await expect(page.getByLabel("Priority is exactly")).toHaveValue("1");
});

test("fits a phone, and has no accessibility violations", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await openTheList(page, "Pro", `?customFieldId=${PRIORITY}&customFieldValue=9`);
  await openPanel(page, "Filter");
  await expect(page.getByLabel("Priority is exactly")).toBeVisible();

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);

  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
});

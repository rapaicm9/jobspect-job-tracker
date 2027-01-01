import { expect, test, type Page } from "@playwright/test";

import {
  anEmail,
  openPalette,
  registerThroughTheForm,
  seedApplications,
  seedCampaign,
} from "./support";

// The frame every signed-in screen renders inside. Reachable only with a
// session, which is what the stack beside this file exists to provide.

const DESTINATIONS = [
  { label: "Board", path: "/board", heading: "Board" },
  { label: "Applications", path: "/applications", heading: "Applications" },
  { label: "Analytics", path: "/analytics", heading: "Analytics" },
  { label: "Reminders", path: "/reminders", heading: "Reminders" },
  { label: "Settings", path: "/settings", heading: "Settings" },
];

/** Reached from inside Settings rather than from the nav. */
const SETTINGS_SECTIONS = ["plan", "custom-fields", "campaigns", "follow-ups"].map((section) => ({
  path: `/settings/${section}`,
  heading: "Settings",
}));

function nav(page: Page) {
  return page.getByRole("navigation", { name: "Primary" });
}

test.describe("the shell", () => {
  test("offers every destination the product has", async ({ page }) => {
    await registerThroughTheForm(page, anEmail());

    await expect(nav(page).getByRole("link")).toHaveText(DESTINATIONS.map((d) => d.label));
  });

  test("marks the destination the user is on", async ({ page }) => {
    await registerThroughTheForm(page, anEmail());

    // Stated, not merely coloured: aria-current is what a screen reader reads,
    // and a background tint is available to nobody who cannot see it.
    await expect(nav(page).getByRole("link", { name: "Applications" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    await expect(nav(page).getByRole("link", { name: "Board" })).not.toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  test("navigates to each one and marks it in turn", async ({ page }) => {
    await registerThroughTheForm(page, anEmail());

    for (const { label, path, heading } of DESTINATIONS) {
      await nav(page).getByRole("link", { name: label }).click();

      await expect(page).toHaveURL(new RegExp(`${path}$`));
      await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
      await expect(nav(page).getByRole("link", { name: label })).toHaveAttribute(
        "aria-current",
        "page",
      );
    }
  });

  test("keeps sign-out reachable from every screen, not just the first", async ({ page }) => {
    await registerThroughTheForm(page, anEmail());

    await nav(page).getByRole("link", { name: "Settings" }).click();
    await expect(page).toHaveURL(/\/settings$/);

    await page.getByRole("button", { name: "Sign out" }).click();

    await expect(page).toHaveURL(/\/login$/);
  });

  test("puts a working skip link first in the tab order", async ({ page }) => {
    await registerThroughTheForm(page, anEmail());

    await page.keyboard.press("Tab");
    const skip = page.getByRole("link", { name: "Skip to content" });
    await expect(skip).toBeFocused();

    await page.keyboard.press("Enter");

    // Focus moving is the whole point. A fragment link to an element that cannot
    // hold focus scrolls the page and leaves the keyboard where it was, which
    // looks like it worked and is not.
    await expect(page.locator("main#main")).toBeFocused();
  });

  test("navigates client-side without a policy violation", async ({ page }) => {
    const violations: string[] = [];
    page.on("console", (message) => {
      if (/content security policy/i.test(message.text())) violations.push(message.text());
    });

    await registerThroughTheForm(page, anEmail());

    // The assertion that earns this test. Prefetches now skip the proxy, so the
    // payload behind each of these was rendered without a policy on its request
    // - and the scripts a client-side transition pulls in still have to be ones
    // the browser will run.
    for (const { label } of DESTINATIONS) {
      await nav(page).getByRole("link", { name: label }).click();
      await expect(page.getByRole("navigation", { name: "Primary" })).toBeVisible();
    }

    expect(violations).toEqual([]);
  });
});

test("an overlay appears at once for whoever asked for less motion", async ({ page }) => {
  await registerThroughTheForm(page, anEmail());
  const backdrop = page.locator('[data-slot="dialog-overlay"]');
  const duration = () =>
    backdrop.evaluate((element) => getComputedStyle(element).animationDuration);

  await openPalette(page);
  expect(await duration()).toBe("0.1s");

  await page.emulateMedia({ reducedMotion: "reduce" });
  expect(await duration()).toBe("0.001s");
});

test("a select gives no room to the input behind it that nobody can see", async ({ page }) => {
  // The library hides it with a style attribute, which the policy refuses.
  await registerThroughTheForm(page, anEmail());
  await page.goto("/applications/new");

  const hidden = page.getByRole("main").locator('input[aria-hidden="true"]');
  await expect(hidden.first()).toBeAttached();
  for (const input of await hidden.all()) {
    expect((await input.boundingBox())?.width).toBeLessThanOrEqual(1);
  }
});

for (const width of [390, 1280, 1440]) {
  test(`nothing moves once the page is up at ${String(width)}px`, async ({ page }) => {
    // The shortcut is known only to the browser, and used to push the page down a line
    // when it arrived.
    await page.setViewportSize({ width, height: 800 });
    await registerThroughTheForm(page, anEmail());
    await page.goto("/board");
    await expect(page.getByText("Ctrl K")).toBeVisible();

    const moved = await page.evaluate(
      () =>
        new Promise<number>((resolve) => {
          let total = 0;
          new PerformanceObserver((list) => {
            for (const entry of list.getEntries())
              total += (entry as { value?: number }).value ?? 0;
          }).observe({ type: "layout-shift", buffered: true });
          // Entries already recorded are delivered in a task of their own.
          setTimeout(() => {
            resolve(total);
          }, 300);
        }),
    );
    expect(moved).toBeLessThan(0.005);
  });
}

test.describe("on a narrow screen", () => {
  // 320 is the width WCAG 1.4.10 asks a page to work at without scrolling both
  // ways. The campaign name is long because the switcher shares the header.
  for (const width of [390, 320]) {
    test(`no destination scrolls sideways at ${String(width)}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      const email = anEmail();
      await registerThroughTheForm(page, email);
      await seedCampaign(email, "Contracting and freelance work, spring 2027");
      await seedApplications(email, [{ stage: "Applied", role: "Frontend Engineer" }]);

      for (const { path, heading } of [...DESTINATIONS, ...SETTINGS_SECTIONS]) {
        await page.goto(path);
        await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();

        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        );
        expect.soft(overflow, `${path} is wider than the screen`).toBe(0);
      }

      // Nothing was hidden to get there: the last link is still reachable.
      const last = page.getByRole("navigation", { name: "Primary" }).getByRole("link").last();
      await last.scrollIntoViewIfNeeded();
      await expect(last).toBeInViewport({ ratio: 1 });
      await expect(page.getByRole("button", { name: "Sign out" })).toBeInViewport({ ratio: 1 });
    });
  }
});

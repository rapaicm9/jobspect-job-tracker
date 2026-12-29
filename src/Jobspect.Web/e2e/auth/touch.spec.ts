import { expect, test, type Page } from "@playwright/test";

import {
  anEmail,
  seedAccount,
  seedApplications,
  seedCampaign,
  seedCustomFields,
  seedPlan,
  seedReminders,
  signInThroughTheForm,
} from "./support";

// What axe has no rule for: 44px under a finger, focus that can be seen, and a
// page that fits. axe's own target-size asks for 24.

const APPLICATION = "88888888-1111-4111-8111-888888888888";

const PUBLIC = ["/", "/login", "/register"];
const SIGNED_IN = [
  "/board",
  "/applications",
  "/applications/new",
  `/applications/${APPLICATION}`,
  "/analytics",
  "/reminders",
  "/settings",
  "/settings/plan",
  "/settings/custom-fields",
  "/settings/campaigns",
  "/settings/follow-ups",
];

async function signIn(page: Page): Promise<void> {
  const email = anEmail();
  // Seeded in a zone of its own, so that Settings offers to take the device's.
  await seedAccount(email, "Etc/UTC");
  await signInThroughTheForm(page, email);
  await expect(page).toHaveURL(/\/applications$/, { timeout: 15_000 });
  await seedPlan(email, "Pro");
  await seedCampaign(email, "Contracting and freelance work, spring 2027");
  await seedCustomFields(email, [
    { id: "stack", label: "Stack", type: "MultiSelect", options: ["Go", "Rust"] },
    { id: "team", label: "Team", type: "SingleSelect", options: ["Platform"] },
  ]);
  await seedApplications(email, [
    { id: APPLICATION, role: "Frontend Engineer", companyName: "Acme", stage: "Applied" },
  ]);
  await seedReminders(email, [{ applicationId: APPLICATION }]);
}

/** Every control too small for a finger, as "name width x height". */
function smallTargets(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const found: string[] = [];
    const controls = document.querySelectorAll<HTMLElement>(
      'a[href], button, select, textarea, input:not([aria-hidden="true"]), [role="checkbox"]',
    );

    for (const control of controls) {
      const style = getComputedStyle(control);
      // A link in a line of text is excused, by this rule and by WCAG's own.
      if (style.display === "inline" || style.visibility === "hidden") continue;

      const box = control.getBoundingClientRect();
      if (box.width === 0 || box.height === 0) continue;
      // On screen only once it has focus.
      if (control.matches(".sr-only, .sr-only *")) continue;

      // A checkbox is pressed through its label and the area drawn around it.
      const after = getComputedStyle(control, "::after");
      const grown = after.content !== "none" && after.position === "absolute";
      const width = grown ? parseFloat(after.width) : box.width;
      const height = grown ? parseFloat(after.height) : box.height;

      if (Math.round(width) < 44 || Math.round(height) < 44) {
        const name = control.getAttribute("aria-label") ?? control.textContent?.trim();
        found.push(
          `${control.tagName.toLowerCase()} "${name ?? ""}" ${String(Math.round(width))}x${String(Math.round(height))}`,
        );
      }
    }

    return [...new Set(found)];
  });
}

test.describe("under a finger", () => {
  test.use({
    viewport: { width: 412, height: 839 },
    hasTouch: true,
    isMobile: true,
    // Not the account's, so that Settings draws the button that takes it.
    timezoneId: "Europe/Belgrade",
  });

  test("every control on every page is 44px", async ({ page }) => {
    test.slow();

    for (const path of PUBLIC) {
      await page.goto(path);
      expect.soft(await smallTargets(page), path).toEqual([]);
    }

    await signIn(page);
    for (const path of SIGNED_IN) {
      await page.goto(path);
      await expect(page.locator('main [data-slot="skeleton"]')).toHaveCount(0);
      expect.soft(await smallTargets(page), path).toEqual([]);
    }
  });
});

test.describe("the bar along the bottom", () => {
  test.use({ viewport: { width: 320, height: 640 } });

  test("shows all five destinations and the count, and covers nothing", async ({ page }) => {
    await signIn(page);
    await page.goto("/applications/new");
    const links = page.getByRole("navigation", { name: "Primary" }).getByRole("link");

    await expect(links).toHaveCount(5);
    for (const link of await links.all()) await expect(link).toBeInViewport({ ratio: 1 });
    await expect(links.nth(3)).toHaveAccessibleName("Reminders 1 unread");
    await expect(links.nth(3).getByText("1", { exact: true })).toBeInViewport({ ratio: 1 });

    // The last control on the longest form, scrolled to by the browser.
    const cancel = page.getByRole("button", { name: "Cancel" });
    await page.evaluate(() => {
      window.scrollTo(0, document.body.scrollHeight);
    });
    const bar = await page.getByRole("navigation", { name: "Primary" }).boundingBox();
    const last = await cancel.boundingBox();
    expect(last!.y + last!.height).toBeLessThanOrEqual(bar!.y);
  });

  test("never hides what the keyboard has reached", async ({ page }) => {
    await signIn(page);
    await page.goto("/applications/new");
    await expect(page.getByLabel("Role")).toBeVisible();
    await page.getByLabel("Role").focus();

    for (let presses = 0; presses < 22; presses += 1) {
      await page.keyboard.press("Tab");
      const hidden = await page.evaluate(() => {
        const focused = document.activeElement;
        const nav = document.querySelector('nav[aria-label="Primary"]');
        if (focused === null || nav === null || nav.contains(focused)) return null;
        if (!document.querySelector("main")?.contains(focused)) return null;

        const box = focused.getBoundingClientRect();
        return box.bottom > nav.getBoundingClientRect().top + 1 ? focused.outerHTML : null;
      });
      expect(hidden, "focused behind the bar").toBeNull();
    }
  });
});

for (const forcedColors of ["none", "active"] as const) {
  // Forced colours paints no shadows, and a shadow is what the focus ring is.
  test(`focus can be seen on every control, forced colours ${forcedColors}`, async ({ page }) => {
    test.slow();
    await page.emulateMedia({ forcedColors });
    await signIn(page);

    for (const path of [...SIGNED_IN]) {
      await page.goto(path);
      await expect(page.locator('main [data-slot="skeleton"]')).toHaveCount(0);

      const unmarked = await page.evaluate(() => {
        const missing: string[] = [];
        const controls = document.querySelectorAll<HTMLElement>(
          'a[href], button:not(:disabled), select:not(:disabled), textarea, input:not([aria-hidden="true"]):not(:disabled), [role="checkbox"]',
        );

        const look = (element: HTMLElement) => {
          const { outlineStyle, outlineWidth, boxShadow, borderColor } = getComputedStyle(element);
          // Where a link covers the card it is on, the ring goes round what it covers.
          const area = getComputedStyle(element, "::after");
          return JSON.stringify([
            outlineStyle === "none" ? "" : outlineWidth,
            boxShadow,
            area.content === "none" ? "" : area.boxShadow,
            borderColor,
          ]);
        };

        for (const control of controls) {
          control.style.setProperty("transition", "none");
          const before = look(control);
          control.focus({ focusVisible: true } as FocusOptions);
          if (document.activeElement === control && look(control) === before) {
            missing.push(control.outerHTML.slice(0, 160));
          }
          control.blur();
        }

        return missing;
      });

      expect.soft(unmarked, path).toEqual([]);
    }
  });
}

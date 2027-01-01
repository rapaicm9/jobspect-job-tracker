import { AxeBuilder } from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

import { applyTheme, expectTheme } from "../theme";

import {
  anEmail,
  dragCardTo,
  dragCardToCloseOut,
  dropSettled,
  failCalls,
  liftCard,
  openCardMenu,
  openPalette,
  openRowMenu,
  openTransitionMenu,
  registerThroughTheForm,
  seedActivity,
  seedApplications,
  seedContacts,
  seedCustomFields,
  seedCampaign,
  seedInterviews,
  seedPlan,
  seedReminders,
} from "./support";

/**
 * Repeated rather than imported from `enums.ts`, which opens with
 * `import 'server-only'` and throws outside a bundler. The canonical list is
 * already held to the contract by the enum agreement suite, so what is repeated
 * here is a fixture rather than a second source of truth.
 */
const STAGES = [
  "Applied",
  "Screening",
  "Interview",
  "Offer",
  "Accepted",
  "Rejected",
  "Withdrawn",
  "Ghosted",
];

// The signed-in half of the product, which e2e/a11y.spec.ts cannot reach: those
// routes redirect to /login without a session, so until this stack existed the
// gate only ever saw the marketing pages.

const ROUTES = ["/board", "/applications", "/analytics", "/reminders", "/settings"];

const SETTINGS = [
  "/settings",
  "/settings/plan",
  "/settings/custom-fields",
  "/settings/campaigns",
  "/settings/follow-ups",
];

// The detail route needs an id, so it cannot join the list above. Fixed rather
// than generated, so the seed and the address agree.
const DETAIL_ID = "55555555-5555-4555-8555-555555555555";
const DETAIL_FIELD = "66666666-6666-4666-8666-666666666666";

// target-size (2.5.8) is off unless the WCAG 2.2 ruleset is asked for by name.
const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

// Both themes, but only here. The ordinary suite runs its whole file twice
// because every spec in it is about colour; the session specs beside this one
// would only sign in twice to prove the same thing, so the theme is scoped to
// the sweep that reads it rather than to a second project.
//
// Applied by class rather than by `colorScheme`, which since dark became the
// default selects neither theme - see ../theme.ts.
for (const theme of ["light", "dark"] as const) {
  test.describe(`${theme} theme`, () => {
    test.beforeEach(async ({ page }) => {
      await applyTheme(page, theme);
    });

    // The sweeps below would all pass against the wrong theme, so one spec in
    // the loop checks that the loop is varying anything at all.
    test("renders in the theme this pass is sweeping", async ({ page }) => {
      await registerThroughTheForm(page, anEmail());

      await expectTheme(page, theme);
    });

    test("the command palette has none while it is open", async ({ page }) => {
      const email = anEmail();
      await registerThroughTheForm(page, email);
      await seedApplications(
        email,
        Array.from({ length: 9 }, () => ({ role: "Analyst", companyName: "Acme" })),
      );

      await openPalette(page);
      // With a command, an application and the line under them all showing.
      await page.getByPlaceholder("Find an application, screen or campaign").fill("anal");
      await expect(page.getByText("Keep typing")).toBeVisible();
      await page.keyboard.press("ArrowDown");

      // A dialog over a combobox is the most accessibility-sensitive thing on
      // this screen, and a sweep with it closed would never see any of it.
      const { violations } = await new AxeBuilder({ page }).withTags(WCAG).analyze();

      expect(
        violations.map((v) => `${v.id} (${v.nodes.length}): ${v.help}`),
        "axe found violations with the palette open",
      ).toEqual([]);
    });

    test("a row's menu has none, whichever of it is highlighted", async ({ page }) => {
      const email = anEmail();
      await registerThroughTheForm(page, email);
      await seedApplications(email, [
        { stage: "Applied", role: "Frontend Engineer", companyName: "Acme" },
      ]);
      await page.goto("/applications");
      await openRowMenu(page, "Frontend Engineer at Acme");

      // A sweep sees what is highlighted and not what could be. Delete is the hard one.
      for (const [key, name] of [
        ["Home", "Screening"],
        ["End", "Delete"],
      ] as const) {
        await page.keyboard.press(key);
        await expect(page.getByRole("menuitem", { name })).toBeFocused();
        await page.evaluate(() =>
          Promise.allSettled(document.getAnimations().map((animation) => animation.finished)),
        );
        const { violations } = await new AxeBuilder({ page }).withTags(WCAG).analyze();
        expect(
          violations.map((v) => `${v.id} (${v.nodes.length}): ${v.help}`),
          `with ${name} highlighted`,
        ).toEqual([]);
      }

      // And the chip under the highlight is the colour that it is beside it.
      const colourOf = (name: string) =>
        page
          .getByRole("menuitem", { name })
          .locator('[data-slot="stage-chip"]')
          .evaluate((chip) => getComputedStyle(chip).color);
      const resting = await colourOf("Interview");
      await page.keyboard.press("Home");
      await page.keyboard.press("ArrowDown");
      await expect(page.getByRole("menuitem", { name: "Interview" })).toBeFocused();
      expect(await colourOf("Interview")).toBe(resting);
    });

    test("the board has none with a card lifted, or a menu open", async ({ page }) => {
      const email = anEmail();
      await registerThroughTheForm(page, email);
      await seedApplications(email, [
        { stage: "Offer", role: "Frontend Engineer", companyName: "Acme" },
      ]);
      await page.goto("/board");

      const sweep = async () => {
        await page.evaluate(() =>
          Promise.allSettled(document.getAnimations().map((animation) => animation.finished)),
        );
        const { violations } = await new AxeBuilder({ page }).withTags(WCAG).analyze();
        return violations.map((v) => `${v.id} (${v.nodes.length}): ${v.help}`);
      };

      await openCardMenu(page, "Frontend Engineer");
      expect(await sweep(), "axe found violations with a card's menu open").toEqual([]);
      await page.keyboard.press("Escape");
      await expect(page.getByRole("menu")).toBeHidden();

      await liftCard(page, "Frontend Engineer");
      expect(await sweep(), "axe found violations with a card lifted").toEqual([]);

      // Over each kind of target, whose ground changes under its text.
      for (const name of ["Screening", "Close out"]) {
        const target = await page.getByRole("region", { name }).boundingBox();
        await page.mouse.move(target!.x + target!.width / 2, target!.y + 200, { steps: 8 });
        await expect(page.getByRole("region", { name })).toHaveAttribute("data-over", "true");
        expect(await sweep(), `axe found violations with a card over ${name}`).toEqual([]);
      }

      await page.keyboard.press("Escape");
      await page.mouse.up();
    });

    test("the board has none with a date on every card", async ({ page }) => {
      // Near ones are the only text on a fill, and the sweep of every route has none:
      // its dates are fixed, so whether one is near depends on the day it is run.
      const inDays = (days: number) =>
        new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
      const email = anEmail();
      await registerThroughTheForm(page, email);
      await seedApplications(email, [
        { stage: "Applied", role: "Closing", applicationDeadline: inDays(1) },
        { stage: "Applied", role: "Closed", applicationDeadline: inDays(-5) },
        {
          stage: "Offer",
          role: "Deciding",
          compensation: { amount: 65000, currency: "GBP" },
          offerDecisionDeadline: inDays(2),
        },
        { stage: "Offer", role: "Weighing", offerDecisionDeadline: inDays(20) },
        { stage: "Offer", role: "Missed", offerDecisionDeadline: inDays(-1) },
      ]);
      await page.goto("/board");
      await expect(page.getByText("Closes tomorrow")).toBeVisible();

      const { violations } = await new AxeBuilder({ page }).withTags(WCAG).analyze();
      expect(violations.map((v) => `${v.id} (${v.nodes.length}): ${v.help}`)).toEqual([]);
    });

    test.describe("on a phone", () => {
      test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

      test("the board has none, at either end of it", async ({ page }) => {
        const email = anEmail();
        await registerThroughTheForm(page, email);
        await seedCampaign(email, "Contracting");
        await seedApplications(email, [
          { stage: "Applied", role: "Frontend Engineer", companyName: "Acme" },
          { stage: "Offer", role: "Product Designer", companyName: "Quillon" },
        ]);
        await page.goto("/board");

        for (const stage of ["Applied", "Offer"]) {
          const link = page.getByRole("navigation", { name: "Stages" }).getByText(stage);
          await link.tap();
          await expect(link).toHaveAttribute("aria-current", "true");

          const { violations } = await new AxeBuilder({ page }).withTags(WCAG).analyze();
          expect(
            violations.map((v) => `${v.id} (${v.nodes.length}): ${v.help}`),
            `axe found violations at ${stage}`,
          ).toEqual([]);
        }
      });
    });

    test("the board has none while it says what a move did", async ({ page }) => {
      const email = anEmail();
      await registerThroughTheForm(page, email);
      await seedApplications(email, [
        { stage: "Applied", role: "Frontend Engineer", companyName: "Acme" },
      ]);
      await page.goto("/board");

      const sweep = async () => {
        await dropSettled(page);
        // Faded in, and judged part way through it would be judged at half its colour.
        await page.evaluate(() =>
          Promise.allSettled(document.getAnimations().map((animation) => animation.finished)),
        );
        const { violations } = await new AxeBuilder({ page }).withTags(WCAG).analyze();
        return violations.map((v) => `${v.id} (${v.nodes.length}): ${v.help}`);
      };

      await dragCardTo(page, "Frontend Engineer", "Interview");
      await expect(page.getByRole("button", { name: "Undo" })).toBeVisible();
      expect(await sweep(), "axe found violations with a move announced").toEqual([]);

      await failCalls(email, ["transition-unavailable"]);
      await dragCardTo(page, "Frontend Engineer", "Offer");
      await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
      expect(await sweep(), "axe found violations with a refusal showing").toEqual([]);
    });

    test("the board's outcome picker has none while it is open", async ({ page }) => {
      // A dialog with no trigger, opened by a drop and reached by no other route,
      // so a sweep of the board at rest never sees any of it.
      const email = anEmail();
      await registerThroughTheForm(page, email);
      await seedApplications(email, [
        { stage: "Offer", role: "Frontend Engineer", companyName: "Acme" },
      ]);
      await page.goto("/board");

      await dragCardToCloseOut(page, "Frontend Engineer");
      await page.evaluate(() =>
        Promise.allSettled(document.getAnimations().map((animation) => animation.finished)),
      );

      const { violations } = await new AxeBuilder({ page }).withTags(WCAG).analyze();

      expect(
        violations.map((v) => `${v.id} (${v.nodes.length}): ${v.help}`),
        "axe found violations with the outcome picker open",
      ).toEqual([]);
    });

    for (const tier of ["Free", "Pro"] as const) {
      test(`no settings section has any on ${tier}`, async ({ page }) => {
        const email = anEmail();
        await registerThroughTheForm(page, email);
        await seedPlan(email, tier);
        await seedCampaign(email, "Contracting");
        await seedCustomFields(email, [
          { label: "Team", type: "SingleSelect", options: ["Platform", "Product"] },
          { label: "Old process", isArchived: true },
        ]);

        for (const section of SETTINGS) {
          await page.goto(section);
          await expect(page.getByRole("heading", { level: 2 }).first()).toBeVisible();

          const { violations } = await new AxeBuilder({ page }).withTags(WCAG).analyze();
          expect(
            violations.map((v) => `${section} ${v.id} (${v.nodes.length}): ${v.help}`),
            `axe found violations on ${section}`,
          ).toEqual([]);
        }
      });
    }

    test("the reminders feed has none, read and unread", async ({ page }) => {
      const email = anEmail();
      await registerThroughTheForm(page, email);
      await seedReminders(email, [{ dismissed: true }, {}]);
      await page.goto("/reminders");
      await expect(page.getByRole("main").getByRole("listitem")).toHaveCount(2);

      const { violations } = await new AxeBuilder({ page }).withTags(WCAG).analyze();
      expect(violations.map((v) => `${v.id} (${v.nodes.length}): ${v.help}`)).toEqual([]);
    });

    test("the shell has no accessibility violations on any destination", async ({ page }) => {
      const email = anEmail();
      await registerThroughTheForm(page, email);

      // One row per stage, so the sweep judges every chip treatment rather than
      // an empty table. The eight surface/foreground pairs exist because no
      // single value cleared both contrast floors, and this is what checks that
      // they still do - in both themes, which is where it went wrong before.
      await seedApplications(
        email,
        STAGES.map((stage, index) => ({
          stage,
          role: `Engineer ${String(index)}`,
          companyName: "Acme",
          source: "LinkedIn",
          compensation: { amount: 65000, currency: "GBP" },
          location: "London",
          workMode: "Hybrid",
          applicationDeadline: "2026-09-01",
        })),
      );

      // One session across the five routes: signing in per route would be five
      // registrations to sweep one header.
      for (const route of ROUTES) {
        await page.goto(route);

        const { violations } = await new AxeBuilder({ page }).withTags(WCAG).analyze();

        expect(
          violations.map((v) => `${route} ${v.id} (${v.nodes.length}): ${v.help}`),
          `axe found violations on ${route}`,
        ).toEqual([]);
      }
    });

    test("the not-found page has none with a session", async ({ page }) => {
      // Signed in it renders a different set of controls from the signed-out
      // version e2e/a11y.spec.ts sweeps - two links and a sign-out form rather
      // than one link - and it is the screen a reader reaches already stuck, so
      // it is the last place a violation should be waiting.
      await registerThroughTheForm(page, anEmail());

      await page.goto("/no-such-page");

      const { violations } = await new AxeBuilder({ page }).withTags(WCAG).analyze();

      expect(
        violations.map((v) => `${v.id} (${v.nodes.length}): ${v.help}`),
        "axe found violations on the not-found page",
      ).toEqual([]);
    });

    test("the application detail has none with every panel populated", async ({ page }) => {
      const email = anEmail();
      await registerThroughTheForm(page, email);

      // Every region filled, because an empty panel sweeps nothing: the contrast
      // of a chip, a link inside a definition list and a rendered instant are all
      // things only a populated screen has.
      await seedCustomFields(email, [{ id: DETAIL_FIELD, label: "Funding stage", type: "Text" }]);
      await seedApplications(email, [
        {
          id: DETAIL_ID,
          role: "Frontend Engineer",
          companyName: "Acme",
          stage: "Offer",
          appliedDate: "2026-08-01",
          applicationDeadline: "2026-09-01",
          offerDecisionDeadline: "2026-09-10",
          source: "LinkedIn",
          compensation: { amount: 65000, currency: "GBP" },
          location: "London",
          workMode: "Hybrid",
          postingUrl: "https://acme.test/jobs/1",
          cvLabel: "CV v3",
          customFields: { [DETAIL_FIELD]: "Series B" },
        },
      ]);
      await seedContacts(email, DETAIL_ID, [
        { name: "Dana Whitfield", role: "HiringManager", email: "dana@acme.test" },
      ]);
      await seedInterviews(email, DETAIL_ID, [
        { scheduledAt: "2026-08-20T09:00:00Z", type: "Technical", format: "Remote" },
      ]);
      // The timeline carries chips on a different surface from the table's, and
      // the composer is the only labelled field on the screen.
      await seedActivity(email, DETAIL_ID, [
        { kind: "Created", toStage: "Applied", occurredAt: "2026-08-01T09:00:00Z" },
        {
          kind: "StageChanged",
          fromStage: "Applied",
          toStage: "Offer",
          transitionKind: "Advance",
          occurredAt: "2026-08-03T09:00:00Z",
        },
        { kind: "Note", note: "Recruiter called.", occurredAt: "2026-08-05T09:00:00Z" },
      ]);

      await page.goto(`/applications/${DETAIL_ID}`);

      // Open, because a closed menu sweeps nothing and a menu over a header is
      // the most accessibility-sensitive thing on this screen.
      await openTransitionMenu(page);

      const { violations } = await new AxeBuilder({ page }).withTags(WCAG).analyze();

      expect(
        violations.map((v) => `${v.id} (${v.nodes.length}): ${v.help}`),
        "axe found violations on the application detail",
      ).toEqual([]);
    });

    test("the applications list has none in any state, wide or narrow", async ({ page }) => {
      const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
      const email = anEmail();
      await registerThroughTheForm(page, email);
      await seedPlan(email, "Pro");
      await seedCustomFields(email, [{ id: DETAIL_FIELD, label: "Team", type: "Text" }]);
      await seedApplications(email, [
        ...STAGES.map((stage) => ({ stage, role: `${stage} one`, companyName: "Acme" })),
        {
          role: "Frontend Engineer",
          companyName: "Acme",
          stage: "Interview",
          rounds: [{ scheduledAt: `${tomorrow}T09:00:00Z` }],
        },
        { role: "Closes soon", applicationDeadline: tomorrow },
      ]);

      const sweep = async () => {
        await page.evaluate(() =>
          Promise.allSettled(document.getAnimations().map((animation) => animation.finished)),
        );
        const { violations } = await new AxeBuilder({ page }).withTags(WCAG).analyze();
        return violations.map((v) => `${v.id} (${v.nodes.length}): ${v.help}`);
      };

      for (const width of [1280, 390]) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto("/applications?lane=Interview,Applied&sortBy=appliedDate");
        await expect(page.getByRole("region", { name: "Next for you" })).toBeVisible();
        expect(await sweep(), `axe found violations at ${width}`).toEqual([]);

        for (const name of ["Filter", "View"]) {
          await page.getByRole("button", { name, exact: true }).click();
          await expect(page.getByRole("dialog", { name })).toBeVisible();
          expect(await sweep(), `axe found violations with ${name} open`).toEqual([]);
          await page.keyboard.press("Escape");
          await expect(page.getByRole("dialog")).toHaveCount(0);
        }

        await openRowMenu(page, "Frontend Engineer at Acme");
        expect(await sweep(), "axe found violations with a row's menu open").toEqual([]);
        await page.keyboard.press("Escape");
      }
    });

    test("the delete confirmation has none while it is open", async ({ page }) => {
      // The only control in the product that destroys something, and a sweep of
      // either screen at rest sees the trigger but never the dialog behind it.
      const email = anEmail();
      await registerThroughTheForm(page, email);
      await seedApplications(email, [
        { id: DETAIL_ID, role: "Frontend Engineer", companyName: "Acme" },
      ]);
      await page.goto("/applications");

      await openRowMenu(page, "Frontend Engineer at Acme");
      await page.getByRole("menuitem", { name: "Delete" }).click();
      await expect(page.getByRole("dialog")).toBeVisible();

      const { violations } = await new AxeBuilder({ page }).withTags(WCAG).analyze();

      expect(
        violations.map((v) => `${v.id} (${v.nodes.length}): ${v.help}`),
        "axe found violations with the delete confirmation open",
      ).toEqual([]);
    });
  });
}

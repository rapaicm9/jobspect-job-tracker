import { expect, test, type Page } from "@playwright/test";

import {
  anEmail,
  applicationRequestCount,
  boardCard,
  closeOutZone,
  dragCardTo,
  dragCardToCloseOut,
  dropOnTarget,
  dropSettled,
  failCalls,
  failStageReads,
  idempotencyKeys,
  liftCard,
  moveAnnouncement,
  openCardMenu,
  openTransitionMenu,
  registerThroughTheForm,
  seedApplications,
  seedCampaign,
  setOutage,
} from "./support";

// Four columns from four filtered reads, honest answers at the three edges a
// board has - a stage with nothing in it, a stage holding more than one page,
// and a stage whose read went down - and the drag that moves a card between
// them.

const DAY = 24 * 60 * 60 * 1000;

/**
 * Dates relative to the machine's clock, because the chip is.
 *
 * An account registered through the form is on UTC - the form sends the browser's
 * zone, which this suite pins - so a UTC calendar day is the day the screen is
 * computing against. Literal dates would pass this week and start failing next week.
 */
function inDays(days: number): string {
  return new Date(Date.now() + days * DAY).toISOString().slice(0, 10);
}

function column(page: Page, stage: string) {
  return page.getByRole("region", { name: stage });
}

/**
 * The board's own alert.
 *
 * Scoped to `main` because Next appends a route announcer to the body with
 * `role="alert"` on it. That one is empty and always present, so an unscoped
 * query matches two things and resolves to the wrong one.
 */
function refusal(page: Page) {
  return page.getByRole("main").getByRole("alert");
}

/**
 * The list's stage filter, scoped to its own fieldset.
 *
 * The sort control beside it is also labelled "Applied" - it is the applied-date
 * sort, pressed by default - so an unscoped query for a pressed button by that
 * name matches two things that mean different things.
 */
function stageFilter(page: Page, stage: string) {
  return page.getByRole("group", { name: "Filter by stage" }).getByRole("button", { name: stage });
}

async function signInWith(page: Page, applications: Record<string, unknown>[]): Promise<string> {
  const email = anEmail();
  await registerThroughTheForm(page, email);

  if (applications.length > 0) await seedApplications(email, applications);
  await page.goto("/board");

  return email;
}

function manyIn(stage: string, count: number) {
  return Array.from({ length: count }, (_, index) => ({
    stage,
    role: `Engineer ${String(index).padStart(3, "0")}`,
    // Descending applied dates, so the order the board renders is the order the
    // API's default sort produces rather than insertion order.
    appliedDate: inDays(-index - 1),
  }));
}

test.describe("the board", () => {
  test("shows the four active stages and nothing else", async ({ page }) => {
    await signInWith(page, [
      { stage: "Applied", role: "One" },
      { stage: "Screening", role: "Two" },
      { stage: "Interview", role: "Three" },
      { stage: "Offer", role: "Four" },
      // Closed, so it belongs behind the chip rather than in a column. ADR 0001
      // keeps unordered outcomes off an axis that means order.
      { stage: "Rejected", role: "Five" },
    ]);

    for (const stage of ["Applied", "Screening", "Interview", "Offer"]) {
      await expect(page.getByRole("heading", { name: stage, level: 2 })).toBeVisible();
    }

    await expect(page.getByRole("heading", { name: "Rejected", level: 2 })).toBeHidden();
    await expect(page.getByText("Five")).toBeHidden();
  });

  test("puts each application in the column its stage names", async ({ page }) => {
    await signInWith(page, [
      { stage: "Applied", role: "Just applied" },
      { stage: "Offer", role: "Got an offer" },
    ]);

    await expect(column(page, "Applied")).toContainText("Just applied");
    await expect(column(page, "Applied")).not.toContainText("Got an offer");
    await expect(column(page, "Offer")).toContainText("Got an offer");
  });

  test("carries role, company and how long ago on a card", async ({ page }) => {
    const applied = inDays(-41);
    await signInWith(page, [
      { stage: "Interview", role: "Frontend Engineer", companyName: "Acme", appliedDate: applied },
    ]);

    const card = column(page, "Interview").getByRole("listitem");

    await expect(card).toContainText("Frontend Engineer");
    await expect(card).toContainText("Acme");
    // An age for a reader, and the machine-readable value kept beside it.
    await expect(card).toContainText("Applied 41 days ago");
    await expect(card.locator("time").first()).toHaveAttribute("datetime", applied);
    // On the link, which covers the card and so is what the pointer is ever over.
    await expect(card.getByRole("link")).toHaveAttribute("title", /^Applied \d+ \w+ \d{4}$/);
  });

  test("links a card to the application it names", async ({ page }) => {
    const id = "77777777-7777-4777-8777-777777777777";
    await signInWith(page, [{ id, stage: "Applied", role: "Frontend Engineer" }]);

    await column(page, "Applied").getByRole("link", { name: "Frontend Engineer" }).click();

    await expect(page).toHaveURL(new RegExp(`/applications/${id}\\?from=board$`));
  });

  test("counts what the column is showing", async ({ page }) => {
    await signInWith(page, manyIn("Screening", 3));

    await expect(column(page, "Screening")).toContainText("3");
    await expect(column(page, "Screening").getByRole("listitem")).toHaveCount(3);
    await expect(column(page, "Screening")).toContainText("3 applications");
  });

  test("says one line for a stage with nothing in it", async ({ page }) => {
    // A job search legitimately has nothing in Offer, and dressing that up as an
    // event would be wrong about it.
    await signInWith(page, [{ stage: "Applied", role: "One" }]);

    await expect(column(page, "Offer")).toContainText("Nothing in this stage.");
    await expect(column(page, "Applied")).toContainText(/1 application(?!s)/);
  });

  test("offers the empty account somewhere to start", async ({ page }) => {
    await signInWith(page, []);

    await expect(page.getByText("No applications yet")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Applied", level: 2 })).toBeHidden();
    await expect(page.getByText("Drag a card")).toBeHidden();
  });

  test("does not call an account with everything closed empty", async ({ page }) => {
    // Every column is empty and the account is anything but new. Offering it
    // "record your first application" would be wrong about what happened.
    await signInWith(page, [{ stage: "Rejected", role: "One" }]);

    await expect(page.getByText("No applications yet")).toBeHidden();
    await expect(page.getByRole("heading", { name: "Applied", level: 2 })).toBeVisible();
    // Nor told to drag a card, when there is not one.
    await expect(page.getByRole("main")).toContainText(
      "Nothing active right now. 1 closed application is in the list.",
    );
    await expect(page.getByText("Drag a card")).toBeHidden();
    await expect(closeOutZone(page)).not.toContainText("Drop a card");
  });

  test("paints in five reads", async ({ page }) => {
    // Four columns and the closed count, and no more. A move costs a write plus
    // this whole paint, so a sixth read here is a sixth on every drag - and the
    // per-IP limiter is already reachable at mouse speed.
    const email = await signInWith(page, [{ stage: "Applied", role: "One" }]);

    const before = await applicationRequestCount(email);
    await page.goto("/board");
    await expect(page.getByRole("heading", { name: "Applied", level: 2 })).toBeVisible();

    expect((await applicationRequestCount(email)) - before).toBe(5);
  });
});

test.describe("what a card says for its stage", () => {
  test("presses a posting that is about to close", async ({ page }) => {
    await signInWith(page, [
      { stage: "Applied", role: "First", applicationDeadline: inDays(0) },
      { stage: "Applied", role: "Second", applicationDeadline: inDays(1) },
      { stage: "Applied", role: "Third", applicationDeadline: inDays(3) },
    ]);

    await expect(boardCard(page, "First")).toContainText("Closes today");
    await expect(boardCard(page, "Second")).toContainText("Closes tomorrow");
    await expect(boardCard(page, "Third")).toContainText("Closes in 3 days");
  });

  test("says nothing about a closing date that is not near yet", async ({ page }) => {
    // A chip on every card is a chip that means nothing.
    await signInWith(page, [
      { stage: "Applied", role: "Far off", applicationDeadline: inDays(30) },
      { stage: "Applied", role: "Undated" },
    ]);

    await expect(boardCard(page, "Far off")).toBeVisible();
    await expect(column(page, "Applied")).not.toContainText("Closes");
  });

  test("calls nothing overdue, and drops the date once somebody has answered", async ({ page }) => {
    // Everything here was sent before its posting closed.
    await signInWith(page, [
      { stage: "Applied", role: "Waiting", applicationDeadline: inDays(-2) },
      { stage: "Screening", role: "Answered", applicationDeadline: inDays(-2) },
      { stage: "Interview", role: "Interviewing", applicationDeadline: inDays(1) },
    ]);

    await expect(boardCard(page, "Waiting")).toContainText(/Closed \d+\s\w+/);
    await expect(boardCard(page, "Answered")).not.toContainText("Closed");
    await expect(boardCard(page, "Interviewing")).not.toContainText("Closes");
    await expect(page.getByRole("main")).not.toContainText("Overdue");
  });

  test("says what an offer pays and when to answer it", async ({ page }) => {
    const pay = { amount: 65000, currency: "GBP" };
    await signInWith(page, [
      {
        stage: "Offer",
        role: "Offered",
        compensation: pay,
        offerDecisionDeadline: inDays(1),
        applicationDeadline: inDays(-20),
      },
      // Kept by the API after the offer has been left, and about nothing by then.
      {
        stage: "Interview",
        role: "Stepped back",
        compensation: pay,
        offerDecisionDeadline: inDays(1),
      },
    ]);

    await expect(boardCard(page, "Offered")).toContainText("£65,000");
    await expect(boardCard(page, "Offered")).toContainText("Decide by tomorrow");
    await expect(boardCard(page, "Offered")).not.toContainText("Closed");
    await expect(boardCard(page, "Stepped back")).not.toContainText("£65,000");
    await expect(boardCard(page, "Stepped back")).not.toContainText("Decide");
  });

  test("changes with the column, before the server has answered", async ({ page }) => {
    await signInWith(page, [
      {
        stage: "Applied",
        role: "Frontend Engineer",
        applicationDeadline: inDays(1),
        compensation: { amount: 65000, currency: "GBP" },
      },
    ]);
    await expect(boardCard(page, "Frontend Engineer")).toContainText("Closes tomorrow");

    let answer = () => {};
    const held = new Promise<void>((resolve) => {
      answer = resolve;
    });
    await page.route("**/board", async (route) => {
      if (route.request().method() === "POST") await held;
      await route.continue();
    });

    await dragCardTo(page, "Frontend Engineer", "Offer");

    await expect(column(page, "Offer")).toContainText("£65,000");
    await expect(column(page, "Offer")).not.toContainText("Closes tomorrow");
    await expect(moveAnnouncement(page)).not.toContainText("moved to Offer");

    answer();
    await expect(moveAnnouncement(page)).toContainText("Frontend Engineer moved to Offer");
  });
});

test.describe("which campaign a card is in", () => {
  test("is said only while the board is showing more than one", async ({ page }) => {
    const email = anEmail();
    await registerThroughTheForm(page, email);
    const first = await seedCampaign(email, "Permanent roles");
    const second = await seedCampaign(email, "Contracting");
    await seedApplications(email, [
      { stage: "Applied", role: "One", campaignId: first },
      { stage: "Interview", role: "Two", campaignId: second },
      // Closed, so it puts nothing on the board to be told apart.
      { stage: "Rejected", role: "Three", campaignId: second },
    ]);

    await page.goto("/board");
    await expect(boardCard(page, "One")).toContainText("Permanent roles");
    await expect(boardCard(page, "Two")).toContainText("Contracting");

    await page.goto(`/board?campaignId=${second}`);
    await expect(boardCard(page, "Two")).toBeVisible();
    await expect(boardCard(page, "Two")).not.toContainText("Contracting");
  });
});

test.describe("a column holding more than one page", () => {
  // One over the API's ceiling, so the notice and its link exist at all. Both are
  // branches that only appear above a threshold no ordinary fixture reaches, and
  // both would otherwise ship unread.
  const OVER_THE_CEILING = 101;

  test("says so rather than showing a hundred and stopping", async ({ page }) => {
    await signInWith(page, manyIn("Applied", OVER_THE_CEILING));

    await expect(column(page, "Applied").getByRole("listitem")).toHaveCount(100);
    await expect(column(page, "Applied")).toContainText("Showing the first 100");
    // In the heading too, which is read a long way above that line.
    await expect(column(page, "Applied").getByText("100+", { exact: true })).toBeVisible();
    await expect(column(page, "Applied")).toContainText("More are not loaded");
  });

  test("hands off to a list that is already filtered to that stage", async ({ page }) => {
    await signInWith(page, manyIn("Applied", OVER_THE_CEILING));

    await column(page, "Applied")
      .getByRole("link", { name: "see every Applied application" })
      .click();

    await expect(page).toHaveURL(/\/applications\?stage=Applied/);
    // The filter is on, not merely in the address bar: the bar's own control
    // reads pressed, which is what the list renders from the parsed value.
    await expect(stageFilter(page, "Applied")).toHaveAttribute("aria-pressed", "true");
    await expect(stageFilter(page, "Offer")).toHaveAttribute("aria-pressed", "false");
    // The open ones. The list draws what was closed from Applied in that lane too, and
    // the column was not showing those.
    await expect(page.getByRole("button", { name: "Active", exact: true })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  test("leaves a column inside the ceiling saying nothing", async ({ page }) => {
    await signInWith(page, manyIn("Applied", 100));

    await expect(column(page, "Applied")).not.toContainText("More are not loaded");
  });
});

test.describe("the closed chip", () => {
  test("counts the applications the board holds no column for", async ({ page }) => {
    await signInWith(page, [
      { stage: "Accepted", role: "One" },
      { stage: "Rejected", role: "Two" },
      { stage: "Withdrawn", role: "Three" },
    ]);

    await expect(page.getByRole("link", { name: "3 closed" })).toBeVisible();
  });

  test("says 100+ rather than a number it does not have", async ({ page }) => {
    // The list endpoint returns no totals, so the count is the length of one
    // bounded read. It is exact right up until it isn't, and then it says so.
    await signInWith(page, manyIn("Ghosted", 101));

    await expect(page.getByRole("link", { name: "100+ closed" })).toBeVisible();
  });

  test("is the only route to them, so it filters the list to all four", async ({ page }) => {
    await signInWith(page, [{ stage: "Rejected", role: "One" }]);

    await page.getByRole("link", { name: "1 closed" }).click();

    await expect(page.getByRole("button", { name: "Closed", exact: true })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(page.getByRole("link", { name: "One" })).toBeVisible();

    // And in no one lane, which is where some of them would be missing.
    await expect(stageFilter(page, "Applied")).toHaveAttribute("aria-pressed", "false");
  });
});

test.describe("a read that failed", () => {
  test("costs one column, not the board", async ({ page }) => {
    const email = anEmail();
    await registerThroughTheForm(page, email);
    await seedApplications(email, [
      { stage: "Applied", role: "Still here" },
      { stage: "Offer", role: "Cannot be read" },
    ]);

    await failStageReads(email, ["Offer"]);
    await page.goto("/board");

    await expect(column(page, "Offer")).toContainText("Offer could not be loaded.");
    // The three that worked are still the answer to what the reader came for.
    await expect(column(page, "Applied")).toContainText("Still here");
    await expect(column(page, "Screening")).toContainText("Nothing in this stage.");
  });

  test("does not let a failed column read as an empty one", async ({ page }) => {
    // The distinction the whole degraded state exists for: "nothing in Offer" is
    // a fact about the job search, and it must not be what an outage looks like.
    const email = anEmail();
    await registerThroughTheForm(page, email);
    await failStageReads(email, ["Offer"]);
    await page.goto("/board");

    await expect(column(page, "Offer")).not.toContainText("Nothing in this stage.");
  });

  test("keeps the closed chip navigable when its count could not be read", async ({ page }) => {
    const email = anEmail();
    await registerThroughTheForm(page, email);
    await failStageReads(email, ["Accepted", "Rejected", "Withdrawn", "Ghosted"]);
    await page.goto("/board");

    // No number, because there isn't one - but the link stays, since it is the
    // only route to the closed applications.
    await expect(page.getByRole("link", { name: "Closed applications" })).toBeVisible();
  });
});

test.describe("dragging a card", () => {
  test("moves it to the column it was dropped on", async ({ page }) => {
    await signInWith(page, [{ stage: "Applied", role: "Frontend Engineer" }]);

    await dragCardTo(page, "Frontend Engineer", "Screening");

    // Both columns, because a move that only adds is a move that duplicated.
    await expect(column(page, "Screening")).toContainText("Frontend Engineer");
    await expect(column(page, "Applied")).not.toContainText("Frontend Engineer");
    await expect(column(page, "Applied")).toContainText("Nothing in this stage.");
  });

  test("lets a card skip a stage", async ({ page }) => {
    // The API permits a jump forward, so a drop is not restricted to the
    // adjacent column.
    await signInWith(page, [{ stage: "Applied", role: "Frontend Engineer" }]);

    await dragCardTo(page, "Frontend Engineer", "Offer");

    await expect(column(page, "Offer")).toContainText("Frontend Engineer");
  });

  test("survives the answer rather than snapping back on success", async ({ page }) => {
    // The assertion that makes the whole design load-bearing. React drops an
    // optimistic value the moment the action settles, so the card stays put only
    // because the action revalidated this route and the columns it re-rendered
    // are the new truth. Remove that revalidation and this goes red while the
    // move still lands - a success that looks exactly like a refusal.
    const email = await signInWith(page, [{ stage: "Applied", role: "Frontend Engineer" }]);

    await dragCardTo(page, "Frontend Engineer", "Interview");
    await expect(column(page, "Interview")).toContainText("Frontend Engineer");

    // Still there a beat later, rather than caught mid-transition. A poll that a
    // race can win is not an assertion.
    await expect(async () => {
      expect(await applicationRequestCount(email)).toBeGreaterThan(1);
      await expect(column(page, "Interview")).toContainText("Frontend Engineer");
    }).toPass();

    await page.reload();
    await expect(column(page, "Interview")).toContainText("Frontend Engineer");
  });

  test("accepts a drop on an earlier column, however far back", async ({ page }) => {
    // The correction case, and the common one: a card moved on by mistake goes
    // back the way it came. A step back is not restricted to the adjacent column
    // any more than a skip forward is, so this drops two stages at once.
    const email = await signInWith(page, [{ stage: "Interview", role: "Frontend Engineer" }]);

    await dragCardTo(page, "Frontend Engineer", "Applied");

    // The announcement first, and deliberately: the columns show the optimistic
    // move the instant the card is dropped, so asserting them proves only that
    // the gesture was understood. This sentence is written when the server has
    // answered, which is what makes the assertion below about a real write.
    await expect(moveAnnouncement(page)).toContainText("Frontend Engineer moved to Applied");

    await expect(column(page, "Applied")).toContainText("Frontend Engineer");
    await expect(column(page, "Interview")).toContainText("Nothing in this stage.");
    expect(await idempotencyKeys(email), "one write was attempted").toHaveLength(1);
  });

  test("puts a refused card back whole", async ({ page }) => {
    // The answer can beat the card to the column it was dropped on. Taking the card
    // back then left it on its way to somewhere that had gone, and it shrank to nothing
    // in the corner of the page first.
    const email = await signInWith(page, [{ stage: "Applied", role: "Frontend Engineer" }]);
    await failCalls(email, ["transition-unavailable"]);
    const width = (await boardCard(page, "Frontend Engineer").boundingBox())!.width;

    await liftCard(page, "Frontend Engineer");
    await page.evaluate(() => {
      const root = document.documentElement;
      root.dataset.narrowest = "9999";
      const look = () => {
        for (const button of document.querySelectorAll("[data-card-menu]")) {
          const card = button.closest("li")!.getBoundingClientRect().width;
          root.dataset.narrowest = String(Math.min(Number(root.dataset.narrowest), card));
        }
        requestAnimationFrame(look);
      };
      look();
    });
    await dropOnTarget(column(page, "Interview"), "the Interview column");

    await expect(refusal(page)).toContainText("Frontend Engineer was not moved.");
    await dropSettled(page);
    await expect(column(page, "Applied")).toContainText("Frontend Engineer");
    const narrowest = await page.evaluate(() => Number(document.documentElement.dataset.narrowest));
    expect(narrowest).toBeGreaterThan(width - 2);
  });

  test("returns the card and says why when the pipeline refuses", async ({ page }) => {
    // The real route to this is a second tab: nothing invalidates another tab's
    // Router Cache, so its board can offer a move the server has already made
    // impossible. Armed here because one browser cannot be made to do it on
    // demand.
    const email = await signInWith(page, [{ stage: "Applied", role: "Frontend Engineer" }]);
    await failCalls(email, ["transition-illegal"]);

    await dragCardTo(page, "Frontend Engineer", "Screening");

    // The server's own sentence, which names both stages.
    await expect(refusal(page)).toContainText("cannot move from");
    // And the card is back, with no rollback code behind it: nothing ever really
    // moved, so the optimistic value simply stopped rendering.
    await expect(column(page, "Applied")).toContainText("Frontend Engineer");
    await expect(column(page, "Screening")).toContainText("Nothing in this stage.");
  });

  test("moves nothing while the pointer is still over the card's own column", async ({ page }) => {
    // A card is as wide as a column, so one picked up by its right edge and nudged
    // left lies mostly over the column behind it while the hand has not left this
    // one. Judged by what the card overlaps, that is a step back nobody asked for.
    const email = await signInWith(page, [{ stage: "Screening", role: "Frontend Engineer" }]);
    const own = await column(page, "Screening").boundingBox();

    const card = await boardCard(page, "Frontend Engineer").boundingBox();
    await page.mouse.move(card!.x + card!.width - 8, card!.y + card!.height - 8);
    await page.mouse.down();
    await page.mouse.move(own!.x + own!.width * 0.2, own!.y + 90, { steps: 16 });
    await page.mouse.up();

    await expect(page.locator("[data-dnd-dragging]")).toHaveCount(0);
    await expect(column(page, "Screening")).toContainText("Frontend Engineer");
    expect(await idempotencyKeys(email), "no write was attempted").toEqual([]);
  });

  test("does not hand a drop on a failed column to the one beside it", async ({ page }) => {
    const email = await signInWith(page, [{ stage: "Applied", role: "Frontend Engineer" }]);
    await failStageReads(email, ["Interview"]);
    await page.reload();

    await dragCardTo(page, "Frontend Engineer", "Interview");

    await expect(page.locator("[data-dnd-dragging]")).toHaveCount(0);
    await expect(column(page, "Applied")).toContainText("Frontend Engineer");
    expect(await idempotencyKeys(email), "no write was attempted").toEqual([]);
  });

  test("takes a drop low on the screen when the columns are short", async ({ page }) => {
    // One application makes four columns two lines tall, and this is the first
    // drag a new account makes. Everything under a heading is that column.
    await signInWith(page, [{ stage: "Applied", role: "Frontend Engineer" }]);
    const target = await column(page, "Screening").boundingBox();

    await liftCard(page, "Frontend Engineer");
    const low = page.viewportSize()!.height - 60;
    await page.mouse.move(target!.x + target!.width / 2, low - 8, { steps: 16 });
    await page.mouse.move(target!.x + target!.width / 2, low, { steps: 4 });
    await page.mouse.up();

    await expect(moveAnnouncement(page)).toContainText("moved to Screening");
    await expect(column(page, "Screening")).toContainText("Frontend Engineer");
  });

  test("reuses one key when the first attempt is still in flight", async ({ page }) => {
    const email = await signInWith(page, [{ stage: "Applied", role: "Frontend Engineer" }]);
    await failCalls(email, ["transition-in-flight"]);

    await dragCardTo(page, "Frontend Engineer", "Screening");

    await expect(column(page, "Screening")).toContainText("Frontend Engineer");

    // Polled rather than read once. The optimistic card renders before the
    // request is even sent, so the screen showing the move says nothing yet about
    // what went out - and the retry waits out a Retry-After on top of that.
    await expect.poll(() => idempotencyKeys(email)).toHaveLength(2);

    // Two requests, one key. A fresh key on the retry is how one drag becomes two
    // moves, which is the guarantee ADR 0011 exists for.
    expect(new Set(await idempotencyKeys(email)).size).toBe(1);
  });

  test("costs one write and one repaint", async ({ page }) => {
    // Five reads for the board plus the move itself. The per-IP limiter is shared
    // by every user of a deployment, and a drag per card multiplies whatever this
    // number is, so it is asserted rather than assumed.
    const email = await signInWith(page, [{ stage: "Applied", role: "Frontend Engineer" }]);

    const before = await applicationRequestCount(email);
    await dragCardTo(page, "Frontend Engineer", "Screening");
    await expect(column(page, "Screening")).toContainText("Frontend Engineer");

    // The repaint the action revalidates into, waited for rather than caught: the
    // optimistic card is on screen before a single request has gone out.
    await expect.poll(() => applicationRequestCount(email)).toBe(before + 5);

    // And it rests there. A sixth read arriving a moment later is exactly the
    // regression this exists to catch, and an assertion that stopped at the fifth
    // would never see it.
    await page.waitForTimeout(1_000);
    expect((await applicationRequestCount(email)) - before).toBe(5);
    expect(await idempotencyKeys(email)).toHaveLength(1);
  });

  test("shows the move without a second round trip to see it", async ({ page }) => {
    await signInWith(page, [{ stage: "Applied", role: "Frontend Engineer" }]);

    // Everything after the move's own request is refused. Nothing legitimate is
    // lost by that - the action re-renders this route inside its own response -
    // so this stays green until somebody reintroduces a follow-up request, and
    // the day that happens it goes red for the right reason.
    let writes = 0;
    await page.route("**/board**", async (route) => {
      if (route.request().method() !== "POST") {
        await route.continue();
        return;
      }

      writes += 1;
      await (writes > 1 ? route.abort("failed") : route.continue());
    });

    await dragCardTo(page, "Frontend Engineer", "Screening");

    await expect(column(page, "Screening")).toContainText("Frontend Engineer");
    await expect(column(page, "Applied")).toContainText("Nothing in this stage.");
  });
});

test.describe("while a card is in hand", () => {
  /** Whether a column is outlined as somewhere the card could go. */
  function isOffered(page: Page, stage: string): Promise<boolean> {
    return column(page, stage).evaluate((element) => {
      const { borderTopColor } = getComputedStyle(element);
      return !/(?:, 0\)|\/ 0\)|transparent)$/.test(borderTopColor);
    });
  }

  test("outlines every column that would take it, and only those", async ({ page }) => {
    const email = await signInWith(page, [{ stage: "Screening", role: "Frontend Engineer" }]);
    await failStageReads(email, ["Offer"]);
    await page.reload();

    const offered = async () => {
      const stages = ["Applied", "Screening", "Interview", "Offer"];
      const answers = await Promise.all(stages.map((stage) => isOffered(page, stage)));
      return stages.filter((_, index) => answers[index]);
    };

    await expect.poll(offered).toEqual([]);

    // Not its own column, and not the one that could not show it arriving.
    await liftCard(page, "Frontend Engineer");
    await expect.poll(offered).toEqual(["Applied", "Interview"]);

    await page.mouse.up();
    await expect.poll(offered).toEqual([]);
  });

  test("keeps every name on screen, however far down it was picked up", async ({ page }) => {
    await signInWith(page, manyIn("Applied", 30));

    await liftCard(page, "Engineer 029");

    for (const stage of ["Applied", "Screening", "Interview", "Offer"]) {
      await expect(page.getByRole("heading", { name: stage, level: 2 })).toBeInViewport();
    }
    await expect(page.getByRole("heading", { name: "Close out" })).toBeInViewport();

    await page.mouse.up();
  });

  test("keeps the names over their columns where the board scrolls", async ({ page }) => {
    // The headings cannot stay put in there, so the names are drawn outside it and
    // have to be kept in step by hand.
    await page.setViewportSize({ width: 390, height: 844 });
    await signInWith(page, manyIn("Interview", 20));

    await page.getByRole("button", { name: "Move Engineer 015" }).focus();
    const name = page.locator('[aria-hidden="true"]').getByText("Interview", { exact: true });

    await expect(name).toBeInViewport({ ratio: 1 });
    await expect
      .poll(async () => {
        // The space the name is given rather than the name, which holds at the edge
        // of the screen for as long as any of its column shows.
        const [label, cards] = await Promise.all([
          name.locator("..").boundingBox(),
          column(page, "Interview").getByRole("listitem").first().boundingBox(),
        ]);
        return Math.round(label!.x - cards!.x);
      })
      .toBe(0);
  });

  test("does not leave the keyboard behind a name", async ({ page }) => {
    // A browser scrolls to what has focus only as far as the edge of the screen,
    // and the names are what is at the edge now.
    await signInWith(page, manyIn("Applied", 30));
    await page.getByRole("link", { name: "Engineer 029" }).focus();

    const heading = page.getByRole("heading", { name: "Applied", level: 2 });
    for (let presses = 0; presses < 24; presses += 1) {
      await page.keyboard.press("ArrowUp");
      const [name, focused] = await Promise.all([
        heading.boundingBox(),
        page.locator(":focus").boundingBox(),
      ]);
      expect(focused!.y).toBeGreaterThan(name!.y + name!.height);
    }
  });
});

test.describe("what a move says it did", () => {
  /** Drags from low in a long column, which is out of sight of the top of the board. */
  async function dragFromLow(page: Page, role: string, stage: string) {
    await liftCard(page, role);
    const target = await column(page, stage).boundingBox();
    const height = page.viewportSize()!.height;

    await page.mouse.move(target!.x + target!.width / 2, height / 2, { steps: 16 });
    await page.mouse.move(target!.x + target!.width / 2, height / 2 + 8, { steps: 4 });
    await page.mouse.up();
  }

  test("can be read from wherever the card was dropped", async ({ page }) => {
    await signInWith(page, manyIn("Applied", 30));

    await dragFromLow(page, "Engineer 028", "Interview");

    await expect(moveAnnouncement(page)).toContainText("Engineer 028 moved to Interview.");
    await expect(moveAnnouncement(page)).toBeInViewport({ ratio: 1 });
  });

  test("says so there when it was refused, without moving the board", async ({ page }) => {
    const email = await signInWith(page, manyIn("Applied", 30));
    await failCalls(email, ["transition-illegal"]);
    const top = () =>
      column(page, "Applied").evaluate(
        (element) => element.getBoundingClientRect().top + window.scrollY,
      );
    const before = await top();

    await dragFromLow(page, "Engineer 028", "Interview");

    await expect(refusal(page)).toContainText("Engineer 028 was not moved.");
    await expect(refusal(page)).toBeInViewport({ ratio: 1 });
    expect(await top()).toBe(before);

    await page.getByRole("button", { name: "Dismiss" }).click();
    await expect(refusal(page)).toBeEmpty();
  });

  test("takes a move back", async ({ page }) => {
    const email = await signInWith(page, [{ stage: "Applied", role: "Frontend Engineer" }]);

    await dragCardTo(page, "Frontend Engineer", "Interview");
    await page.getByRole("button", { name: "Undo" }).click();

    await expect(moveAnnouncement(page)).toContainText("Frontend Engineer is back in Applied.");
    await expect(column(page, "Applied")).toContainText("Frontend Engineer");
    await expect(column(page, "Interview")).toContainText("Nothing in this stage.");
    await expect(page.getByRole("button", { name: "Move Frontend Engineer" })).toBeFocused();

    // Two intents, so two keys: replaying the first would be answered with the move
    // it made rather than with a new one.
    expect(new Set(await idempotencyKeys(email)).size).toBe(2);
    await expect(page.getByRole("button", { name: "Undo" })).toBeHidden();
  });

  test("takes a close-out back, and says what did not come with it", async ({ page }) => {
    await signInWith(page, [{ stage: "Interview", role: "Frontend Engineer" }]);

    const picker = await dragCardToCloseOut(page, "Frontend Engineer");
    await picker.getByRole("button", { name: "Rejected" }).click();
    await expect(page.getByRole("link", { name: "1 closed" })).toBeVisible();

    await page.keyboard.press("ControlOrMeta+z");

    await expect(moveAnnouncement(page)).toContainText("Frontend Engineer is back in Interview.");
    await expect(moveAnnouncement(page)).toContainText("Its reminders stay off");
    await expect(column(page, "Interview")).toContainText("Frontend Engineer");
    await expect(page.getByRole("link", { name: "0 closed" })).toBeVisible();
  });

  test("tries again with the key it started with", async ({ page }) => {
    // The first attempt may have landed and only its answer been lost, so another
    // go under a new key is how one drag becomes two moves.
    const email = await signInWith(page, [{ stage: "Applied", role: "Frontend Engineer" }]);
    await failCalls(email, ["transition-unavailable"]);

    await dragCardTo(page, "Frontend Engineer", "Interview");
    await expect(refusal(page)).toContainText("was not moved");

    await failCalls(email, []);
    await page.getByRole("button", { name: "Try again" }).click();

    await expect(moveAnnouncement(page)).toContainText("moved to Interview");
    expect(new Set(await idempotencyKeys(email)).size).toBe(1);
  });
});

test.describe("closing a card out", () => {
  test("says where a card is closed out before anybody has picked one up", async ({ page }) => {
    // Most applications go straight to an outcome, and a target that only appeared
    // mid-drag was one nobody could know about.
    await signInWith(page, [{ stage: "Applied", role: "Frontend Engineer" }]);

    await expect(closeOutZone(page)).toContainText("Drop a card here, or use its menu.");
  });

  test("asks which outcome rather than deciding one", async ({ page }) => {
    // The drop is the question, not the answer. Nothing moves and nothing is
    // written until the picker has been answered - a card that left its column
    // here would be claiming a decision the user has not made.
    const email = await signInWith(page, [{ stage: "Applied", role: "Frontend Engineer" }]);

    const picker = await dragCardToCloseOut(page, "Frontend Engineer");

    await expect(picker).toContainText("How did it end?");
    await expect(picker).toContainText("Frontend Engineer, in Applied.");
    expect(await idempotencyKeys(email), "no write was attempted").toEqual([]);

    // The columns are deliberately not read here. The picker is modal, so the
    // board behind it is out of the accessibility tree and `column()` finds
    // nothing at all - which is correct, and is why the card's position is
    // asserted by the dismissal spec below instead of from in here.
  });

  test("offers Accepted from Offer and from nowhere else", async ({ page }) => {
    // The state machine, asserted where a user meets it: Accepted is the one
    // outcome that has to be earned, so only an application holding an offer can
    // reach it. Offering it elsewhere would invite a refusal.
    await signInWith(page, [
      { stage: "Offer", role: "Has an offer" },
      { stage: "Applied", role: "Just applied" },
    ]);

    const fromOffer = await dragCardToCloseOut(page, "Has an offer");
    await expect(fromOffer).toContainText("How did the offer end?");
    // The one outcome whose name does not say who said no.
    await expect(fromOffer.getByRole("button", { name: "Withdrawn" })).toContainText(
      "You turned it down",
    );
    for (const outcome of ["Accepted", "Rejected", "Withdrawn", "Ghosted"]) {
      await expect(fromOffer.getByRole("button", { name: outcome })).toBeVisible();
    }

    await fromOffer.getByRole("button", { name: "Cancel" }).click();
    await expect(fromOffer).toBeHidden();

    const fromApplied = await dragCardToCloseOut(page, "Just applied");
    await expect(fromApplied.getByRole("button", { name: "Accepted" })).toBeHidden();
    await expect(fromApplied.getByRole("button", { name: "Withdrawn" })).toContainText(
      "You pulled out",
    );
    for (const outcome of ["Rejected", "Withdrawn", "Ghosted"]) {
      await expect(fromApplied.getByRole("button", { name: outcome })).toBeVisible();
    }
  });

  test("takes the card off the board and counts it under the chip", async ({ page }) => {
    // The board holds no column for a closed application (ADR 0001), so the card
    // leaves rather than moving. The chip is the only route to it from here.
    await signInWith(page, [{ stage: "Applied", role: "Frontend Engineer" }]);
    await expect(page.getByRole("link", { name: "0 closed" })).toBeVisible();

    const picker = await dragCardToCloseOut(page, "Frontend Engineer");
    await picker.getByRole("button", { name: "Rejected" }).click();

    await expect(column(page, "Applied")).toContainText("Nothing in this stage.");
    await expect(page.getByRole("link", { name: "1 closed" })).toBeVisible();
  });

  test("survives the answer rather than snapping back on success", async ({ page }) => {
    // React drops an optimistic value the moment the action settles, so the card
    // stays gone only because the action revalidated this route. Remove that and
    // this goes red while the close still lands.
    await signInWith(page, [{ stage: "Applied", role: "Frontend Engineer" }]);

    const picker = await dragCardToCloseOut(page, "Frontend Engineer");
    await picker.getByRole("button", { name: "Withdrawn" }).click();

    await expect(column(page, "Applied")).toContainText("Nothing in this stage.");

    await page.reload();
    await expect(column(page, "Applied")).toContainText("Nothing in this stage.");
    await expect(page.getByRole("link", { name: "1 closed" })).toBeVisible();
  });

  test("changes nothing when the picker is dismissed", async ({ page }) => {
    const email = await signInWith(page, [{ stage: "Applied", role: "Frontend Engineer" }]);

    const picker = await dragCardToCloseOut(page, "Frontend Engineer");
    await picker.getByRole("button", { name: "Cancel" }).click();

    await expect(picker).toBeHidden();
    await expect(column(page, "Applied")).toContainText("Frontend Engineer");
    expect(await idempotencyKeys(email), "no write was attempted").toEqual([]);
  });

  test("returns the card and says why when the pipeline refuses", async ({ page }) => {
    const email = await signInWith(page, [{ stage: "Applied", role: "Frontend Engineer" }]);
    await failCalls(email, ["transition-illegal"]);

    const picker = await dragCardToCloseOut(page, "Frontend Engineer");
    await picker.getByRole("button", { name: "Ghosted" }).click();

    // The board's one alert region, shared with the drag: by the time it renders
    // the card is back where it was, which may be scrolled out of view.
    await expect(refusal(page)).toContainText("cannot move from");
    await expect(column(page, "Applied")).toContainText("Frontend Engineer");
  });

  test("reuses one key when the first attempt is still in flight", async ({ page }) => {
    const email = await signInWith(page, [{ stage: "Applied", role: "Frontend Engineer" }]);
    await failCalls(email, ["transition-in-flight"]);

    const picker = await dragCardToCloseOut(page, "Frontend Engineer");
    await picker.getByRole("button", { name: "Rejected" }).click();

    await expect.poll(() => idempotencyKeys(email)).toHaveLength(2);

    // Two requests, one key. A fresh key on the retry is how one close-out becomes
    // two moves, which is the guarantee ADR 0011 exists for.
    expect(new Set(await idempotencyKeys(email)).size).toBe(1);
  });

  test("costs one write and one repaint", async ({ page }) => {
    // The same budget the drag has. The per-IP limiter is shared by every user of
    // a deployment, so a second gesture that cost more would be worth knowing
    // about before it shipped.
    const email = await signInWith(page, [{ stage: "Applied", role: "Frontend Engineer" }]);

    const before = await applicationRequestCount(email);
    const picker = await dragCardToCloseOut(page, "Frontend Engineer");
    await picker.getByRole("button", { name: "Rejected" }).click();

    await expect(column(page, "Applied")).toContainText("Nothing in this stage.");
    await expect.poll(() => applicationRequestCount(email)).toBe(before + 5);

    // And it rests there. A sixth read arriving a moment later is exactly the
    // regression this exists to catch.
    await page.waitForTimeout(1_000);
    expect((await applicationRequestCount(email)) - before).toBe(5);
    expect(await idempotencyKeys(email)).toHaveLength(1);
  });
});

test.describe("a card", () => {
  test("opens from anywhere on it", async ({ page }) => {
    const id = "77777777-7777-4777-8777-777777777778";
    await signInWith(page, [{ id, stage: "Applied", role: "Frontend Engineer" }]);
    const card = await boardCard(page, "Frontend Engineer").boundingBox();

    await page.mouse.click(card!.x + card!.width / 2, card!.y + card!.height - 8);

    await expect(page).toHaveURL(new RegExp(`/applications/${id}\\?from=board$`));
  });

  test("does not open because it was dragged", async ({ page }) => {
    // The press that ends a drag ends on a link as well.
    await signInWith(page, [{ stage: "Applied", role: "Frontend Engineer" }]);

    await liftCard(page, "Frontend Engineer");
    await page.mouse.up();
    await dragCardTo(page, "Frontend Engineer", "Interview");

    await expect(moveAnnouncement(page)).toContainText("moved to Interview");
    await expect(page).toHaveURL(/\/board$/);
  });

  test("is a click however long the button is held", async ({ page }) => {
    // dnd-kit's own rule starts a drag after a fifth of a second of stillness.
    const id = "77777777-7777-4777-8777-777777777779";
    await signInWith(page, [{ id, stage: "Applied", role: "Frontend Engineer" }]);

    await boardCard(page, "Frontend Engineer")
      .getByRole("link")
      .click({ delay: 600, position: { x: 20, y: 8 } });

    await expect(page).toHaveURL(new RegExp(`/applications/${id}\\?from=board$`));
  });
});

test.describe("the board on a keyboard", () => {
  const focused = (page: Page) => page.locator(":focus");

  test("stops at one card in each column, and goes between the rest by arrow", async ({ page }) => {
    await signInWith(page, [
      ...manyIn("Applied", 30),
      { stage: "Interview", role: "Interviewing" },
      { stage: "Offer", role: "Offered" },
    ]);
    await page.getByRole("link", { name: "Add application" }).focus();

    // The card and its menu, and then the next column. It was sixty to the offer.
    for (const name of [
      "Engineer 000",
      "Move Engineer 000",
      "Interviewing",
      "Move Interviewing",
      "Offered",
    ]) {
      await page.keyboard.press("Tab");
      await expect(focused(page)).toHaveAccessibleName(name);
    }

    await page.keyboard.press("ArrowLeft");
    await expect(focused(page)).toHaveAccessibleName("Interviewing");
    // Over the column with nothing in it.
    await page.keyboard.press("ArrowLeft");
    await expect(focused(page)).toHaveAccessibleName("Engineer 000");

    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowDown");
    await expect(focused(page)).toHaveAccessibleName("Engineer 002");
    await page.keyboard.press("End");
    await expect(focused(page)).toHaveAccessibleName("Engineer 029");
    await expect(focused(page)).toBeInViewport({ ratio: 1 });

    // Each column is come back to where it was left, by arrow and by Tab.
    await page.keyboard.press("ArrowUp");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowLeft");
    await expect(focused(page)).toHaveAccessibleName("Engineer 028");
    await page.keyboard.press("Tab");
    await expect(focused(page)).toHaveAccessibleName("Move Engineer 028");
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Home");
    await expect(focused(page)).toHaveAccessibleName("Engineer 000");
    // Nothing above it, so it stays.
    await page.keyboard.press("ArrowUp");
    await expect(focused(page)).toHaveAccessibleName("Engineer 000");
  });

  test("says so to whoever is using one", async ({ page }) => {
    await signInWith(page, [{ stage: "Applied", role: "Frontend Engineer" }]);
    const help = page.getByText("Arrow keys go from card to card");
    // The loading screen has the sentence in it too, unseen, to be as tall as it.
    await expect(boardCard(page, "Frontend Engineer")).toBeVisible();
    await expect(help).toBeHidden();

    await page.getByRole("link", { name: "Add application" }).focus();
    await page.keyboard.press("Tab");
    await expect(focused(page)).toHaveAccessibleName("Frontend Engineer");
    await expect(help).toBeVisible();
    await expect(page.getByText("Drag a card")).toBeHidden();
  });

  test("keeps a stop when the card it was on has gone", async ({ page }) => {
    await signInWith(page, manyIn("Applied", 3));
    await page.getByRole("link", { name: "Engineer 001" }).focus();

    const menu = await openCardMenu(page, "Engineer 001");
    await menu.getByRole("menuitem", { name: "Rejected" }).click();
    await expect(moveAnnouncement(page)).toContainText("closed out as Rejected");

    await expect(column(page, "Applied").locator('[tabindex="0"]')).toHaveCount(2);
  });
});

test.describe("coming back from a card", () => {
  test("leads to the board it was opened from, in the same campaign", async ({ page }) => {
    const email = anEmail();
    await registerThroughTheForm(page, email);
    const campaignId = await seedCampaign(email, "Contracting");
    await seedApplications(email, [{ stage: "Applied", role: "Frontend Engineer", campaignId }]);
    await page.goto(`/board?campaignId=${campaignId}`);

    await column(page, "Applied").getByRole("link", { name: "Frontend Engineer" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Frontend Engineer" })).toBeVisible();
    await expect(page.getByRole("link", { name: "All applications" })).toHaveCount(0);
    await page.getByRole("main").getByRole("link", { name: "Board" }).click();

    await expect(page).toHaveURL(new RegExp(`/board\\?campaignId=${campaignId}$`));
    await expect(boardCard(page, "Frontend Engineer")).toBeVisible();
  });

  test("leads there after deleting it too", async ({ page }) => {
    await signInWith(page, [{ stage: "Applied", role: "Frontend Engineer" }]);

    await column(page, "Applied").getByRole("link", { name: "Frontend Engineer" }).click();
    await expect(async () => {
      await page.getByRole("button", { name: "Delete" }).click();
      await expect(page.getByRole("dialog")).toBeVisible({ timeout: 1_000 });
    }).toPass({ timeout: 15_000 });
    await page.getByRole("dialog").getByRole("button", { name: "Delete" }).click();

    await expect(page).toHaveURL(/\/board$/);
    await expect(page.getByText("No applications yet")).toBeVisible();
  });
});

test.describe("while it loads", () => {
  for (const { name, width, touch } of [
    { name: "a laptop", width: 1280, touch: false },
    { name: "a tablet", width: 820, touch: true },
    // Where the sentence under the title is longer than its line.
    { name: "a narrow window", width: 640, touch: false },
    { name: "a phone", width: 390, touch: true },
  ]) {
    test(`stands where the board will be on ${name}`, async ({ browser }) => {
      const context = await browser.newContext({
        viewport: { width, height: 844 },
        hasTouch: touch,
        isMobile: touch,
        timezoneId: "UTC",
      });
      const page = await context.newPage();
      const email = anEmail();
      await registerThroughTheForm(page, email);
      await seedApplications(email, [
        { stage: "Applied", role: "One", companyName: "Acme" },
        { stage: "Screening", role: "Two", companyName: "Acme" },
      ]);

      // Until the loading screen has been fetched ahead of the click. Without it the
      // click is a page load, which may well have the board ready with the rest of it
      // and nothing to stand in for.
      await page.waitForLoadState("networkidle");
      // Held at its reads, so that what stands in for it can be measured.
      await setOutage(email, { mode: "slow" });
      await page.getByRole("navigation", { name: "Primary" }).getByText("Board").click();
      const main = page.getByRole("main");
      const blocks = main.locator('[data-slot="skeleton"].rounded-lg');
      await expect(blocks).toHaveCount(12);
      const stood = [await blocks.nth(0).boundingBox(), await blocks.nth(3).boundingBox()];

      await expect(boardCard(page, "One")).toBeVisible({ timeout: 20_000 });
      const stands = [
        await boardCard(page, "One").boundingBox(),
        await boardCard(page, "Two").boundingBox(),
      ];

      for (const [index, before] of stood.entries()) {
        const after = stands[index]!;
        expect(Math.abs(after.x - before!.x), "sideways").toBeLessThanOrEqual(1);
        expect(Math.abs(after.y - before!.y), "down").toBeLessThanOrEqual(1);
        expect(Math.abs(after.width - before!.width), "wider").toBeLessThanOrEqual(1);
        expect(Math.abs(after.height - before!.height), "taller").toBeLessThanOrEqual(1);
      }
      await context.close();
    });
  }
});

test.describe("a card's menu", () => {
  test("offers what a drop would, and nothing else", async ({ page }) => {
    await signInWith(page, [
      { stage: "Offer", role: "Has an offer" },
      { stage: "Applied", role: "Just applied" },
    ]);

    const offers = async (role: string) => {
      const menu = await openCardMenu(page, role);
      const names = await menu.getByRole("menuitem").allInnerTexts();
      await page.keyboard.press("Escape");
      await expect(menu).toBeHidden();
      return names.map((name) => name.split("\n")[0]);
    };

    expect(await offers("Just applied")).toEqual([
      "Screening",
      "Interview",
      "Offer",
      "Rejected",
      "Withdrawn",
      "Ghosted",
    ]);
    expect(await offers("Has an offer")).toEqual([
      "Applied",
      "Screening",
      "Interview",
      "Accepted",
      "Rejected",
      "Withdrawn",
      "Ghosted",
    ]);
  });

  test("closes an application in two clicks", async ({ page }) => {
    const email = await signInWith(page, [{ stage: "Applied", role: "Frontend Engineer" }]);

    const menu = await openCardMenu(page, "Frontend Engineer");
    await menu.getByRole("menuitem", { name: "Rejected" }).click();

    await expect(moveAnnouncement(page)).toContainText("closed out as Rejected");
    await expect(column(page, "Applied")).toContainText("Nothing in this stage.");
    await expect(page.getByRole("link", { name: "1 closed" })).toBeVisible();
    // The last card there was, and still possible to take back.
    await expect(page.getByRole("main")).toContainText("Nothing active right now.");
    await expect(page.getByRole("button", { name: "Undo" })).toBeVisible();
    expect(await idempotencyKeys(email)).toHaveLength(1);
  });

  test("does not call a job somebody took closed out", async ({ page }) => {
    await signInWith(page, [{ stage: "Offer", role: "Product Designer", companyName: "Quillon" }]);

    const menu = await openCardMenu(page, "Product Designer");
    await menu.getByRole("menuitem", { name: "Accepted" }).click();

    await expect(moveAnnouncement(page)).toContainText("You accepted Product Designer at Quillon.");
  });

  test("moves a card without a pointer, and keeps hold of it", async ({ page }) => {
    await signInWith(page, [
      { stage: "Applied", role: "Moving" },
      { stage: "Interview", role: "Already there" },
    ]);
    const button = page.getByRole("button", { name: "Move Moving" });

    await expect(async () => {
      await button.press("Enter");
      await expect(page.getByRole("menu")).toBeVisible({ timeout: 1_000 });
    }).toPass({ timeout: 15_000 });
    await expect(page.getByRole("menuitem", { name: "Screening" })).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");

    await expect(moveAnnouncement(page)).toContainText("Moving moved to Interview");
    await expect(
      column(page, "Interview").getByRole("button", { name: "Move Moving" }),
    ).toBeFocused();

    // Still there once everything the move set off has finished.
    await page.waitForTimeout(700);
    await expect(button).toBeFocused();
  });

  test("goes to the card beside the one that closed", async ({ page }) => {
    await signInWith(page, [
      { stage: "Applied", role: "Somewhere else" },
      { stage: "Interview", role: "Closing", appliedDate: "2026-08-02" },
      { stage: "Interview", role: "Staying", appliedDate: "2026-08-01" },
    ]);

    const rejectWithKeys = async (role: string) => {
      await openCardMenu(page, role);
      await page.keyboard.press("r");
      await expect(page.getByRole("menuitem", { name: "Rejected" })).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(moveAnnouncement(page)).toContainText(`${role} closed out`);
    };

    // Left alone, it is the same card.
    await openCardMenu(page, "Closing");
    await page.keyboard.press("Escape");
    await expect(page.getByRole("button", { name: "Move Closing" })).toBeFocused();

    await rejectWithKeys("Closing");
    await expect(page.getByRole("button", { name: "Move Staying" })).toBeFocused();

    await rejectWithKeys("Staying");
    await expect(page.getByRole("heading", { name: "Interview" })).toBeFocused();
  });

  test("gives the card back when the pipeline refuses", async ({ page }) => {
    const email = await signInWith(page, [{ stage: "Applied", role: "Frontend Engineer" }]);
    await failCalls(email, ["transition-illegal"]);

    const menu = await openCardMenu(page, "Frontend Engineer");
    await menu.getByRole("menuitem", { name: "Interview" }).press("Enter");

    await expect(refusal(page)).toContainText("Frontend Engineer was not moved.");
    await expect(
      column(page, "Applied").getByRole("button", { name: "Move Frontend Engineer" }),
    ).toBeFocused();
  });

  test("tells two cards for the same role apart", async ({ page }) => {
    await signInWith(page, [
      { stage: "Applied", role: "Product Manager", companyName: "Acme" },
      { stage: "Applied", role: "Product Manager", companyName: "Globex" },
    ]);

    for (const company of ["Acme", "Globex"]) {
      const button = page.getByRole("button", { name: `Move Product Manager at ${company}` });
      await expect(button).toHaveCount(1);
    }
  });
});

test.describe("under a finger", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("moves with the menu, and holds the board still", async ({ page }) => {
    await signInWith(page, [{ stage: "Applied", role: "Frontend Engineer" }]);
    const scrolled = () =>
      column(page, "Applied").evaluate((element) => element.parentElement!.scrollLeft);

    await expect(async () => {
      await page.getByRole("button", { name: "Move Frontend Engineer" }).tap();
      await expect(page.getByRole("menu")).toBeVisible({ timeout: 1_000 });
    }).toPass({ timeout: 15_000 });

    // Polled, because it opens from slightly smaller than it ends up.
    for (const item of await page.getByRole("menuitem").all()) {
      await expect.poll(async () => (await item.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    }

    await page.getByRole("menuitem", { name: "Offer" }).tap();
    await expect(moveAnnouncement(page)).toContainText("moved to Offer");
    expect(await scrolled()).toBe(0);
  });

  test("gives the screen to the cards", async ({ page }) => {
    await signInWith(page, [{ stage: "Applied", role: "Frontend Engineer" }]);

    // A third of the way down is where they were.
    expect((await boardCard(page, "Frontend Engineer").boundingBox())!.y).toBeLessThan(240);
    await expect(page.getByText("Your four active stages")).toBeHidden();
    // Nor a key to press, on something that has none.
    await expect(page.getByRole("button", { name: "Search" })).toBeVisible();
    await expect(page.getByText("Ctrl K")).toBeHidden();
  });

  test("still says so when there is nothing on it", async ({ page }) => {
    await signInWith(page, [{ stage: "Rejected", role: "One" }]);

    await expect(page.getByText("Nothing active right now.")).toBeVisible();
  });

  test("puts a card's menu level with its role", async ({ page }) => {
    await signInWith(page, [{ stage: "Applied", role: "Frontend Engineer" }]);
    const card = boardCard(page, "Frontend Engineer");
    const middle = async (locator: ReturnType<typeof card.locator>) => {
      const box = await locator.boundingBox();
      return box!.y + box!.height / 2;
    };

    const role = await middle(card.getByRole("link"));
    const dots = await middle(card.getByRole("button").locator("svg"));
    expect(Math.abs(role - dots)).toBeLessThanOrEqual(1);
  });

  test("is where it was left when a card is opened and closed again", async ({ page }) => {
    await signInWith(page, [{ stage: "Applied", role: "One" }, ...manyIn("Offer", 30)]);
    const place = () =>
      column(page, "Offer").evaluate((element) => [
        Math.round(element.parentElement!.scrollLeft),
        Math.round(window.scrollY),
      ]);

    await boardCard(page, "Engineer 020").scrollIntoViewIfNeeded();
    const left = await place();
    expect(left[0]).toBeGreaterThan(600);
    expect(left[1]).toBeGreaterThan(600);

    await boardCard(page, "Engineer 020").getByRole("link").tap();
    await expect(page).toHaveURL(/\/applications\//);
    await expect(page.getByRole("heading", { level: 1, name: "Engineer 020" })).toBeVisible();
    await page.goBack();

    await expect(boardCard(page, "Engineer 020")).toBeInViewport();
    await expect.poll(place).toEqual(left);
    await expect(page.getByRole("button", { name: /^Offer/ })).toHaveAttribute(
      "aria-current",
      "true",
    );
  });

  test("names all four stages, and goes to one", async ({ page }) => {
    await signInWith(page, [...manyIn("Applied", 30), { stage: "Offer", role: "The only offer" }]);
    const stages = page.getByRole("navigation", { name: "Stages" }).getByRole("button");

    await expect(stages).toHaveText(["Applied30", "Screening0", "Interview0", "Offer1"]);
    for (const stage of await stages.all()) await expect(stage).toBeInViewport({ ratio: 1 });
    await expect(stages.first()).toHaveAttribute("aria-current", "true");

    // From low in a long column, where the one card in the next is a long way up.
    await boardCard(page, "Engineer 025").scrollIntoViewIfNeeded();
    await expect(stages.last()).toBeInViewport({ ratio: 1 });
    await stages.last().tap();

    await expect(boardCard(page, "The only offer")).toBeInViewport({ ratio: 1 });
    await expect(stages.last()).toHaveAttribute("aria-current", "true");
    await expect(stages.first()).not.toHaveAttribute("aria-current");
    await expect(page.getByRole("heading", { name: "Offer", level: 2 })).toBeFocused();
  });

  test("shows there is a next column, however narrow it is", async ({ page }) => {
    await signInWith(page, [
      { stage: "Applied", role: "One" },
      { stage: "Screening", role: "Two" },
    ]);

    for (const width of [320, 360, 390, 430]) {
      await page.setViewportSize({ width, height: 700 });
      const [first, second] = await Promise.all([
        column(page, "Applied").boundingBox(),
        boardCard(page, "Two").boundingBox(),
      ]);
      const edge = width - 24;

      expect(first!.x + first!.width, `Applied fits at ${String(width)}px`).toBeLessThan(edge);
      expect(second!.x, `Screening begins at ${String(width)}px`).toBeLessThan(edge - 8);
    }
  });

  test("has no place to drop a card, having no way to drag one", async ({ page }) => {
    await signInWith(page, [{ stage: "Applied", role: "Frontend Engineer" }]);

    await expect(column(page, "Applied")).toBeVisible();
    await expect(closeOutZone(page)).toHaveCount(0);
    await expect(
      page.getByText("Close out", { exact: true }).filter({ visible: true }),
    ).toHaveCount(0);
  });
});

test.describe("on a very wide screen", () => {
  test.use({ viewport: { width: 1920, height: 1080 } });

  test("takes the room, without moving the header it shares", async ({ page }) => {
    await signInWith(page, [{ stage: "Applied", role: "Frontend Engineer" }]);
    const measure = async () => {
      const [main, brand, title] = await Promise.all([
        page.getByRole("main").boundingBox(),
        page.getByRole("link", { name: "Jobspect" }).boundingBox(),
        page.getByRole("heading", { level: 1 }).boundingBox(),
      ]);
      return { width: main!.width, brand: brand!.x, title: title!.x };
    };

    const board = await measure();
    expect(board.width).toBe(1536);
    expect(board.title).toBe(board.brand);

    // The list has lanes of its own to put in it.
    await page.goto("/applications");
    expect(await measure()).toEqual(board);

    // Lines of text have no use for it.
    await page.goto("/reminders");
    const reminders = await measure();
    expect(reminders.width).toBe(1152);
    expect(reminders.brand).toBe(board.brand);
  });
});

test.describe("the drag against the policy", () => {
  test("lifts a card without violating the content security policy", async ({ page }) => {
    // The assertion that earns its place, because every other drag test passed
    // while this was broken. dnd-kit injects the stylesheet that positions the
    // lifted card, and `style-src` here is nonce-based - so an untagged one is
    // refused, the card lifts to the top-left corner of the page and stays
    // there, and nothing in the DOM says anything is wrong. Every drag test
    // still passed. The browser's own complaint is the only thing that notices.
    //
    // Discriminated by directive rather than by the blocked content, and that is
    // forced rather than chosen: `sample` is only populated when the policy names
    // `'report-sample'`, so it is the empty string for every violation here and
    // filtering on it asserts nothing at all. Checked by mutation - a version of
    // this test that read `sample` stayed green with the nonce removed entirely.
    //
    // `style-src-elem` is the stylesheet, which is the one that matters. One
    // `style-src-attr` violation survives on purpose: dnd-kit clears an element's
    // styles by writing an empty `style` attribute, and a nonce cannot cover a
    // style attribute at all. Blocking an empty attribute removes nothing, and
    // relaxing the policy to permit every inline style in the application would
    // be a poor trade for a silent log line.
    const blocked: string[] = [];
    await page.addInitScript(() => {
      document.addEventListener("securitypolicyviolation", (event) => {
        const violation = event as SecurityPolicyViolationEvent;
        console.log(`BLOCKED ${violation.effectiveDirective}`);
      });
    });
    page.on("console", (message) => {
      if (message.text() === "BLOCKED style-src-elem") blocked.push(message.text());
    });

    await signInWith(page, [{ stage: "Applied", role: "Frontend Engineer" }]);
    await dragCardTo(page, "Frontend Engineer", "Screening");
    await expect(column(page, "Screening")).toContainText("Frontend Engineer");

    expect(blocked).toEqual([]);
  });
});

test.describe("the move as motion", () => {
  const ID = "99999999-9999-4999-8999-999999999999";
  const GROUP = `::view-transition-group(card-${ID})`;

  /**
   * Records the view transitions the browser actually ran.
   *
   * The DOM cannot answer this: a card that moves with no animation and a card
   * that animates leave identical markup, which is the failure commit 3 spent a
   * day on. `document.getAnimations()` reports the user-agent animations driving
   * the `::view-transition-*` pseudo-elements, and those exist only if a
   * transition really started - so this is the assertion, and everything else on
   * this screen is already covered by the specs above.
   *
   * Polled on a frame rather than read once, because a transition is over in
   * 200ms and an `await` can easily outlast it.
   */
  async function recordViewTransitions(page: Page): Promise<void> {
    await page.addInitScript(() => {
      const seen: { name: string; duration: number }[] = [];
      (window as unknown as { __viewTransitions: typeof seen }).__viewTransitions = seen;

      const poll = () => {
        for (const animation of document.getAnimations()) {
          const pseudo = (animation.effect as KeyframeEffect | null)?.pseudoElement ?? null;
          if (pseudo === null || !pseudo.startsWith("::view-transition-group(")) continue;

          if (!seen.some((entry) => entry.name === pseudo)) {
            seen.push({
              name: pseudo,
              duration: Number(animation.effect?.getComputedTiming().duration ?? 0),
            });
          }
        }

        requestAnimationFrame(poll);
      };

      requestAnimationFrame(poll);
    });
  }

  function ranTransitions(page: Page) {
    return page.evaluate(
      () =>
        (window as unknown as { __viewTransitions: { name: string; duration: number }[] })
          .__viewTransitions,
    );
  }

  /**
   * Waits for the card's own transition and answers with what ran.
   *
   * Polled rather than read once, and not for the usual reason: the assertion
   * that the card is in the other column resolves as soon as React has committed
   * the DOM, and the transition starts on the frame after that. Reading once at
   * that moment finds nothing and reads as a broken feature.
   */
  async function transitionFor(page: Page, group: string) {
    await expect
      .poll(async () => (await ranTransitions(page)).map((entry) => entry.name), {
        message: `no view transition ran for ${group}`,
      })
      .toContain(group);

    return (await ranTransitions(page)).find((entry) => entry.name === group);
  }

  test("animates the card that moved, at the duration the tokens set", async ({ page }) => {
    await recordViewTransitions(page);
    await signInWith(page, [{ id: ID, stage: "Applied", role: "Frontend Engineer" }]);

    await dragCardTo(page, "Frontend Engineer", "Screening");
    await expect(column(page, "Screening")).toContainText("Frontend Engineer");

    // 200ms is `--duration-base`, the token named for cards and menus. Reading it
    // through the token is also what gives the reduced-motion case below its
    // answer without a second mechanism.
    expect((await transitionFor(page, GROUP))?.duration).toBe(200);
  });

  test("passes under the names at the top of the columns", async ({ page }) => {
    // What is named is painted over what is not for as long as a transition runs,
    // and the cards are named - so a heading that is not disappears beneath them.
    // Read off the styles because the names do not animate, which leaves nothing
    // running to find.
    await signInWith(page, [{ id: ID, stage: "Applied", role: "Frontend Engineer" }]);

    await expect(column(page, "Applied")).toBeVisible();
    const layers = await page
      .getByRole("heading", { name: /^(Applied|Screening|Interview|Offer)$/, level: 2 })
      .evaluateAll((headings) =>
        headings.map((heading) => {
          const style = getComputedStyle(heading.parentElement!);
          return style.getPropertyValue("view-transition-name");
        }),
      );

    expect(layers).not.toContain("none");
    expect(new Set(layers).size).toBe(4);
  });

  test("proves the policy does not block the name", async ({ page }) => {
    // A view transition is driven by `view-transition-name`, which React sets as
    // a property on the element's style object. The style *attribute* is blocked
    // here - `style-src` is nonce-based and a nonce cannot cover an attribute -
    // but direct property assignment is a different thing and is not. This is
    // that distinction asserted rather than read: had it been blocked there would
    // be no named group at all, only the unnamed root.
    await recordViewTransitions(page);
    await signInWith(page, [{ id: ID, stage: "Applied", role: "Frontend Engineer" }]);

    await dragCardTo(page, "Frontend Engineer", "Interview");
    await expect(column(page, "Interview")).toContainText("Frontend Engineer");

    await transitionFor(page, GROUP);
  });

  test("animates the card back when the pipeline refuses", async ({ page }) => {
    // The rollback is the half worth animating: a refusal used to be
    // indistinguishable from a move that never started, because both left the
    // card where it was with no motion in between.
    const email = await signInWith(page, [{ id: ID, stage: "Applied", role: "Frontend Engineer" }]);
    await recordViewTransitions(page);
    await failCalls(email, ["transition-illegal"]);
    await page.goto("/board");

    await dragCardTo(page, "Frontend Engineer", "Screening");
    await expect(refusal(page)).toContainText("cannot move from");
    await expect(column(page, "Applied")).toContainText("Frontend Engineer");

    await transitionFor(page, GROUP);
  });

  test("collapses to instant when reduced motion is asked for", async ({ page }) => {
    // 1ms, not zero and not absent. The transition still happens, so nothing
    // about the move changes shape - it simply takes no time, which is the answer
    // the duration tokens already give every other animation in the product. The
    // token is doing this, not a rule of its own: `--duration-base` is already
    // 1ms inside the reduced-motion media query.
    //
    // `emulateMedia` rather than the `reducedMotion` fixture, which moved under
    // `contextOptions` in Playwright 1.62 and cannot be set per test any more.
    await recordViewTransitions(page);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await signInWith(page, [{ id: ID, stage: "Applied", role: "Frontend Engineer" }]);

    await dragCardTo(page, "Frontend Engineer", "Screening");
    await expect(column(page, "Screening")).toContainText("Frontend Engineer");

    expect((await transitionFor(page, GROUP))?.duration).toBe(1);
  });
});

test.describe("a move made somewhere else", () => {
  test("reaches the board when it is next opened", async ({ page }) => {
    // A behaviour worth holding whatever makes it true, rather than a test for
    // one line: removing `revalidatePath('/board')` does not turn this red,
    // because any revalidation in an action already drops the client Router
    // Cache. What must not regress is the user-visible fact - a move made on the
    // detail screen is on the board the next time it is opened, without a reload.
    const id = "88888888-8888-4888-8888-888888888888";
    const email = anEmail();
    await registerThroughTheForm(page, email);
    await seedApplications(email, [{ id, stage: "Applied", role: "Frontend Engineer" }]);

    // Visited first, so the board is in the Router Cache to go stale.
    await page.goto("/board");
    await expect(column(page, "Applied")).toContainText("Frontend Engineer");

    await page.goto(`/applications/${id}`);
    const menu = await openTransitionMenu(page);
    await menu.getByRole("menuitem", { name: "Interview" }).click();

    // Waited out before navigating, because leaving mid-move is a different test.
    // Read from the header's own stage chip: the page has an "Interviews" section
    // whatever stage it is at, so a bare text query is satisfied before the move
    // has been sent.
    await expect(page.getByRole("heading", { level: 1 }).locator("..")).toContainText("Interview");

    // Navigated rather than reloaded: a reload would bypass the Router Cache and
    // pass however stale the cache is.
    await page.getByRole("banner").getByRole("link", { name: "Board" }).click();
    await expect(page).toHaveURL(/\/board$/, { timeout: 15_000 });

    // Longer than the default five seconds, and the reason is the same one the
    // registration helper gives: this single assertion waits on a client-side
    // navigation and then on the board's five parallel reads. At six workers the
    // default budget runs out here first, which showed up as the columns not
    // existing yet rather than as the card being in the wrong one.
    await expect(column(page, "Interview")).toContainText("Frontend Engineer", {
      timeout: 15_000,
    });
    await expect(column(page, "Applied")).toContainText("Nothing in this stage.");
  });
});

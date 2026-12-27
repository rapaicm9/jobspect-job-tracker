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

test("the header's sign-up link has the outline of a button", async ({ page }) => {
  await page.goto("/");
  const link = page.getByRole("banner").getByRole("link", { name: "Create an account" });

  const [border, control] = await link.evaluate((element) => {
    const probe = document.body.appendChild(document.createElement("i"));
    probe.style.color = "var(--input)";
    return [getComputedStyle(element).borderTopColor, getComputedStyle(probe).color];
  });

  expect(border).toBe(control);
});

test("a shared link has a picture and a full address", async ({ page, request, baseURL }) => {
  await page.goto("/");
  const head = (selector: string, attribute: string) =>
    page.locator(`head ${selector}`).getAttribute(attribute);

  expect(await head('meta[property="og:title"]', "content")).toBe(await page.title());
  expect(await head('meta[name="twitter:card"]', "content")).toBe("summary_large_image");
  // The browser normalises a bare origin with a slash, and Next leaves it off.
  expect(new URL((await head('link[rel="canonical"]', "href")) ?? "").href).toBe(`${baseURL}/`);

  const picture = (await head('meta[property="og:image"]', "content")) ?? "";
  expect(picture).toMatch(new RegExp(`^${baseURL}/`));
  expect((await request.get(picture)).headers()["content-type"]).toBe("image/png");
  expect(await head('meta[property="og:image:alt"]', "content")).toBeTruthy();
});

test("the sitemap lists the pages that need no account", async ({ request, baseURL }) => {
  const listed = [
    ...(await (await request.get("/sitemap.xml")).text()).matchAll(/<loc>(.*?)<\/loc>/g),
  ];

  expect(listed.map(([, address]) => address)).toEqual([
    `${baseURL}/`,
    `${baseURL}/register`,
    `${baseURL}/login`,
  ]);
  expect(await (await request.get("/robots.txt")).text()).toContain(`${baseURL}/sitemap.xml`);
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

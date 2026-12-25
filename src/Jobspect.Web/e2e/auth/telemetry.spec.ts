import { expect, test } from "@playwright/test";

import {
  anEmail,
  collectedTelemetry,
  registerThroughTheForm,
  seedApplications,
  seedCustomFields,
  seedPlan,
  tracedCalls,
} from "./support";

const APPLICATION = "99999999-1111-4111-8111-999999999999";
const FIELD = "99999999-2222-4222-8222-999999999999";

test("one trace covers the page and the calls it made", async ({ page }) => {
  const email = anEmail();
  await registerThroughTheForm(page, email);
  await page.goto("/board");

  const calls = await tracedCalls(email);
  const call = calls.findLast(({ path }) => path === "/api/v1/applications");
  const traceId = call?.traceparent?.split("-")[1];
  expect(traceId, "the call carried a trace").toMatch(/^[0-9a-f]{32}$/);

  await expect(async () => {
    const batches = (await collectedTelemetry()).split("\n").filter((b) => b.includes(traceId!));

    expect(batches.join("\n")).toContain('"/board"');
    expect(batches.join("\n")).toContain("/api/v1/applications");
  }).toPass();
});

test("nothing about the person or their search is sent", async ({ page }) => {
  const email = anEmail();
  await registerThroughTheForm(page, email);
  await seedPlan(email, "Pro");
  await seedCustomFields(email, [{ id: FIELD, label: "Zebra label", type: "Text" }]);
  await seedApplications(email, [
    {
      id: APPLICATION,
      role: "Quagga wrangler",
      companyName: "Okapi Ltd",
      customFields: { [FIELD]: "axolotl" },
    },
  ]);

  await page.goto(`/applications?customFieldId=${FIELD}&customFieldValue=axolotl`);
  await page.getByRole("link", { name: "Quagga wrangler" }).first().click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Quagga wrangler");
  await page.getByLabel("Add a note").fill("narwhal");
  await page.getByRole("button", { name: "Add note" }).click();
  await expect(page.getByRole("list", { name: "Activity" })).toContainText("narwhal");

  // Waited for by the detail screen's own route, so this cannot pass by reading
  // before anything was sent.
  const last = (await tracedCalls(email)).at(-1)?.traceparent?.split("-")[1];
  await expect(async () => {
    expect(await collectedTelemetry()).toContain(last!);
  }).toPass();

  const sent = (await collectedTelemetry()).toLowerCase();
  expect(sent).toContain("/applications/[id]");
  for (const secret of [
    email,
    "quagga",
    "okapi",
    "axolotl",
    "zebra",
    "narwhal",
    APPLICATION,
    FIELD,
    "customfieldvalue",
    "bearer",
  ]) {
    expect(sent.includes(secret.toLowerCase()), `"${secret}" was sent`).toBe(false);
  }
});

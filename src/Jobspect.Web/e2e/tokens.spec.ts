import { expect, expectTheme, LIGHT_PROJECT, test } from "./theme";

// The palette was solved against contrast targets rather than picked by eye,
// so the targets are worth asserting: a token edited to a nicer-looking value
// that quietly drops below 4.5:1 is exactly the regression this catches.
//
// Colours are resolved through a canvas rather than parsed from
// getComputedStyle, because the browser reports whatever notation the author
// wrote and only the painted sRGB bytes are comparable.
async function readTokens(page: import("@playwright/test").Page, names: string[]) {
  return page.evaluate((tokenNames) => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 1;
    const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
    const styles = getComputedStyle(document.documentElement);

    const toRgb = (value: string): [number, number, number] => {
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = value.trim();
      ctx.fillRect(0, 0, 1, 1);
      const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
      return [r, g, b];
    };

    return Object.fromEntries(
      tokenNames.map((name) => [name, toRgb(styles.getPropertyValue(name))]),
    ) as Record<string, [number, number, number]>;
  }, names);
}

function contrast(a: [number, number, number], b: [number, number, number]) {
  const lum = ([r, g, b]: [number, number, number]) => {
    const [R, G, B] = [r, g, b].map((v) => {
      const s = v / 255;
      return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * R + 0.7152 * G + 0.0722 * B;
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const STAGES = ["applied", "screening", "interview", "offer"] as const;
const OUTCOMES = ["accepted", "rejected", "withdrawn", "ghosted"] as const;

const NAMES = [
  "--background",
  "--foreground",
  "--card",
  "--muted",
  "--muted-foreground",
  "--secondary",
  "--secondary-foreground",
  "--primary",
  "--primary-foreground",
  "--primary-hover",
  "--destructive-foreground",
  "--destructive-hover",
  "--focus-ring",
  "--border",
  "--border-strong",
  "--chart-series",
  "--chart-neutral",
  ...STAGES.flatMap((s) => [`--stage-${s}`, `--stage-${s}-surface`, `--stage-${s}-foreground`]),
  ...OUTCOMES.flatMap((o) => [
    `--outcome-${o}`,
    `--outcome-${o}-surface`,
    `--outcome-${o}-foreground`,
  ]),
];

// What a mark or a control is drawn on. Cards are lighter than the page in dark,
// so a colour measured against the page alone can fail where most of them are.
const GROUNDS = ["--background", "--card"] as const;

// Every floor below holds in both themes by construction, so a lane that had
// quietly stopped applying its class would go on passing while testing dark
// twice. This is the one assertion that can tell the two runs apart.
test("the page renders the theme its project asked for", async ({ page }, testInfo) => {
  await page.goto("/");

  await expectTheme(page, testInfo.project.name === LIGHT_PROJECT ? "light" : "dark");
});

test("body text and UI boundaries clear their WCAG floors", async ({ page }) => {
  await page.goto("/");
  const t = await readTokens(page, NAMES);

  expect(contrast(t["--foreground"], t["--background"])).toBeGreaterThanOrEqual(4.5);
  expect(contrast(t["--muted-foreground"], t["--background"])).toBeGreaterThanOrEqual(4.5);
  expect(contrast(t["--primary"], t["--background"])).toBeGreaterThanOrEqual(4.5);
  expect(contrast(t["--primary-foreground"], t["--primary"])).toBeGreaterThanOrEqual(4.5);

  // --border is a divider and exempt from 1.4.11; --border-strong identifies a
  // control and is not. Neither is the ring that says which control has focus.
  for (const ground of GROUNDS) {
    expect(contrast(t["--muted-foreground"], t[ground]), ground).toBeGreaterThanOrEqual(4.5);
    expect(contrast(t["--border-strong"], t[ground]), ground).toBeGreaterThanOrEqual(3);
    expect(contrast(t["--focus-ring"], t[ground]), ground).toBeGreaterThanOrEqual(3);
  }
});

test("a button keeps its label readable under the pointer", async ({ page }) => {
  await page.goto("/");
  const t = await readTokens(page, NAMES);

  // axe looks at a page nobody is pointing at, so it never sees these.
  for (const fill of ["--primary", "--destructive"]) {
    expect(
      contrast(t[`${fill}-foreground`], t[`${fill}-hover`]),
      `${fill} label on hover`,
    ).toBeGreaterThanOrEqual(4.5);
  }
});

test("a selected control does not read as a hovered one", async ({ page }) => {
  await page.goto("/");
  const t = await readTokens(page, NAMES);

  // --secondary marks the current nav item, the palette's highlighted row and a
  // pressed filter; --muted is what those same controls paint on hover. The two
  // held the same value once, which left hovering an unselected filter looking
  // exactly like selecting it.
  expect(contrast(t["--secondary"], t["--muted"]), "selected vs hover").toBeGreaterThanOrEqual(
    1.25,
  );

  // It is still a surface with text on it.
  expect(contrast(t["--secondary-foreground"], t["--secondary"])).toBeGreaterThanOrEqual(4.5);
});

test("every chip reads against its own surface", async ({ page }) => {
  await page.goto("/");
  const t = await readTokens(page, NAMES);

  for (const name of [...STAGES.map((s) => `stage-${s}`), ...OUTCOMES.map((o) => `outcome-${o}`)]) {
    expect(
      contrast(t[`--${name}-foreground`], t[`--${name}-surface`]),
      `${name} chip text`,
    ).toBeGreaterThanOrEqual(4.5);

    // The identity colour is a non-text mark: dots, chart series, chip borders.
    for (const ground of GROUNDS) {
      expect(contrast(t[`--${name}`], t[ground]), `${name} on ${ground}`).toBeGreaterThanOrEqual(3);
    }
  }
});

test("both chart slots are legible marks and tell each other apart", async ({ page }) => {
  await page.goto("/");
  const t = await readTokens(page, NAMES);

  // Chart marks are non-text, so 3:1 is the floor they answer to - the same one
  // the stage and outcome identity colours clear above.
  for (const ground of GROUNDS) {
    expect(contrast(t["--chart-series"], t[ground]), `series, ${ground}`).toBeGreaterThanOrEqual(3);
    expect(contrast(t["--chart-neutral"], t[ground]), `neutral, ${ground}`).toBeGreaterThanOrEqual(
      3,
    );
  }

  // The neutral stands for "not recorded" and shares a chart with Withdrawn,
  // which is near-neutral by decision. Nothing else in the palette is at risk of
  // colliding with it, and that pair is, so it is the one asserted.
  expect(
    contrast(t["--chart-neutral"], t["--outcome-withdrawn"]),
    "not-recorded vs Withdrawn",
  ).toBeGreaterThanOrEqual(1.4);
});

test("Withdrawn is not taken for a stage", async ({ page }) => {
  await page.goto("/");
  const t = await readTokens(page, NAMES);

  // By how much of a colour it has, which is none to speak of. Its chip sits at the same
  // lightness as Screening's in light, so that is all there is between them.
  const colour = (name: string) =>
    Math.max(...t[`--${name}-surface`]) - Math.min(...t[`--${name}-surface`]);
  for (const stage of STAGES) {
    expect(colour("outcome-withdrawn"), stage).toBeLessThanOrEqual(colour(`stage-${stage}`) / 2);
  }
});

test("the stage ramp is ordered and the outcome scale is not", async ({ page }) => {
  await page.goto("/");
  const t = await readTokens(page, NAMES);

  // Further along is visually heavier. Which direction that runs depends on the
  // theme, so the assertion is monotonicity against the page, not lightness.
  const weights = STAGES.map((s) => contrast(t[`--stage-${s}`], t["--background"]));
  for (let i = 1; i < weights.length; i++) {
    expect(weights[i], `${STAGES[i]} vs ${STAGES[i - 1]}`).toBeGreaterThan(weights[i - 1]);
  }

  // Outcomes are unordered, so their chip surfaces must not imply a rank.
  const surfaces = OUTCOMES.map((o) => contrast(t[`--outcome-${o}-surface`], t["--background"]));
  expect(Math.max(...surfaces) - Math.min(...surfaces)).toBeLessThan(0.1);
});

test("the four stages stay distinguishable in greyscale", async ({ page }) => {
  await page.goto("/");
  const t = await readTokens(page, NAMES);

  // Colour is redundant encoding — every chip shows its name — but a pair that
  // collapses entirely in greyscale is still worth knowing about.
  for (const group of [STAGES.map((s) => `stage-${s}`), OUTCOMES.map((o) => `outcome-${o}`)]) {
    for (let i = 0; i < group.length; i++) {
      for (let j = i + 1; j < group.length; j++) {
        expect(
          contrast(t[`--${group[i]}`], t[`--${group[j]}`]),
          `${group[i]} vs ${group[j]}`,
        ).toBeGreaterThanOrEqual(1.06);
      }
    }
  }
});

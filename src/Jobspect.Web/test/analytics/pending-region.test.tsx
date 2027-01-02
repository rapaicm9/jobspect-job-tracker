// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react";
import { withNuqsTestingAdapter } from "nuqs/adapters/testing";
import { afterEach, expect, it } from "vitest";

import { PendingRegion } from "@/features/analytics/components/pending-region";

afterEach(cleanup);

const NAMES = { a: "Job search", b: "Contracting" };

function region(drawnFor: string | null) {
  return (
    <PendingRegion
      label="Figures"
      param="campaignId"
      drawnFor={drawnFor}
      byDefault={null}
      names={NAMES}
      none="All campaigns"
    >
      57 applications
    </PendingRegion>
  );
}

it("says that the figures belong to the last choice until the next ones are here", () => {
  const { rerender } = render(region("a"), {
    wrapper: withNuqsTestingAdapter({ searchParams: "?campaignId=b" }),
  });

  const figures = screen.getByRole("region", { name: "Figures" });
  expect(figures.getAttribute("aria-busy")).toBe("true");
  expect(screen.getByRole("status").textContent).toBe("Loading Contracting…");

  rerender(region("b"));
  expect(figures.getAttribute("aria-busy")).toBe("false");
  expect(screen.getByRole("status").textContent).toBe("Showing Contracting.");
});

it("has nothing to say about figures nobody has changed", () => {
  render(region("a"), { wrapper: withNuqsTestingAdapter({ searchParams: "?campaignId=a" }) });

  expect(screen.getByRole("status").textContent).toBe("");
});

it("takes an address without a choice for all of them", () => {
  const { rerender } = render(region("a"), {
    wrapper: withNuqsTestingAdapter({ searchParams: "" }),
  });
  expect(screen.getByRole("status").textContent).toBe("Loading All campaigns…");

  rerender(region(null));
  expect(screen.getByRole("status").textContent).toBe("Showing All campaigns.");
});

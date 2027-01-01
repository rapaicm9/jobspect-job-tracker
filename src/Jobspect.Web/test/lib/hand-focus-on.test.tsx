// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react";
import { useRef } from "react";
import { createPortal } from "react-dom";
import { afterEach, describe, expect, it, vi } from "vitest";

import { handFocusOn } from "@/lib/hand-focus-on";

interface ScreenProps {
  there: boolean;
  next: () => HTMLElement | null;
}

function Screen({ there, next }: ScreenProps) {
  return (
    <>
      <button type="button">Elsewhere</button>
      {there ? (
        <button type="button" ref={handFocusOn(next)}>
          Clear
        </button>
      ) : (
        <input aria-label="Search" />
      )}
    </>
  );
}

const search = () => screen.queryByLabelText("Search");

afterEach(cleanup);

describe("a control that goes while it has focus", () => {
  it("hands it to what is there once it has gone", async () => {
    const { rerender } = render(<Screen there next={search} />);
    screen.getByText("Clear").focus();

    rerender(<Screen there={false} next={search} />);
    await Promise.resolve();

    expect(document.activeElement).toBe(search());
  });

  it("keeps it for as long as the control is there", async () => {
    const next = vi.fn(search);
    const { rerender } = render(<Screen there next={next} />);
    screen.getByText("Clear").focus();

    rerender(<Screen there next={next} />);
    await Promise.resolve();

    expect(document.activeElement).toBe(screen.getByText("Clear"));
    expect(next).not.toHaveBeenCalled();
  });

  it("leaves it alone when it was somewhere else", async () => {
    const next = vi.fn(search);
    const { rerender } = render(<Screen there next={next} />);
    screen.getByText("Elsewhere").focus();

    rerender(<Screen there={false} next={next} />);
    await Promise.resolve();

    expect(document.activeElement).toBe(screen.getByText("Elsewhere"));
    expect(next).not.toHaveBeenCalled();
  });

  it("leaves it alone when it was put somewhere on purpose in the meantime", async () => {
    const next = vi.fn(search);
    const { rerender } = render(<Screen there next={next} />);
    screen.getByText("Clear").focus();

    rerender(<Screen there={false} next={next} />);
    screen.getByText("Elsewhere").focus();
    await Promise.resolve();

    expect(document.activeElement).toBe(screen.getByText("Elsewhere"));
    expect(next).not.toHaveBeenCalled();
  });

  it("hands it on from any of a group that goes together", async () => {
    const Group = ({ there }: { there: boolean }) =>
      there ? (
        <div ref={handFocusOn(search)}>
          <button type="button">Close out</button>
        </div>
      ) : (
        <input aria-label="Search" />
      );
    const { rerender } = render(<Group there />);
    screen.getByText("Close out").focus();

    rerender(<Group there={false} />);
    await Promise.resolve();

    expect(document.activeElement).toBe(search());
  });

  it("hands it on from a menu of the group's that is drawn elsewhere", async () => {
    const Group = ({ there }: { there: boolean }) => {
      const menu = useRef<HTMLDivElement>(null);

      return there ? (
        <div ref={handFocusOn(search, menu)}>
          {createPortal(
            <div ref={menu}>
              <button type="button">Ghosted</button>
            </div>,
            document.body,
          )}
        </div>
      ) : (
        <input aria-label="Search" />
      );
    };
    const { rerender } = render(<Group there />);
    screen.getByText("Ghosted").focus();

    rerender(<Group there={false} />);
    await Promise.resolve();

    expect(document.activeElement).toBe(search());
  });
});

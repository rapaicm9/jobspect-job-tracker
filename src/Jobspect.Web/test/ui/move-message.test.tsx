// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { MoveMessage, type Message } from "@/ui/move-message";

const SENTENCE = "Frontend Engineer at Acme moved to Interview.";

function moved(run = vi.fn()): Message {
  return { kind: "done", text: SENTENCE, action: { kind: "undo", run }, answering: false };
}

const REFUSED: Message = {
  kind: "refused",
  text: "Frontend Engineer at Acme was not moved.",
  action: null,
  answering: false,
};

function wait(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("how long a message stays", () => {
  it("goes on its own once there has been time to read it", () => {
    const onDismiss = vi.fn();
    render(<MoveMessage message={moved()} onDismiss={onDismiss} />);

    wait(9_000);
    expect(onDismiss).not.toHaveBeenCalled();

    wait(1_500);
    expect(onDismiss).toHaveBeenCalledOnce();
  });

  it("waits for as long as somebody is on it", () => {
    // Reaching for Undo is exactly when it must not go.
    const onDismiss = vi.fn();
    render(<MoveMessage message={moved()} onDismiss={onDismiss} />);
    const undo = screen.getByRole("button", { name: "Undo" });

    fireEvent.focus(undo);
    wait(60_000);
    expect(onDismiss).not.toHaveBeenCalled();

    fireEvent.blur(undo);
    wait(10_500);
    expect(onDismiss).toHaveBeenCalledOnce();
  });

  it("does not go while its own action is still being answered", () => {
    const onDismiss = vi.fn();
    render(<MoveMessage message={{ ...moved(), answering: true }} onDismiss={onDismiss} />);

    wait(60_000);

    expect(onDismiss).not.toHaveBeenCalled();
  });

  it("leaves a refusal up until it is dismissed", () => {
    // It says something did not happen. Missing it is believing that it did.
    const onDismiss = vi.fn();
    render(<MoveMessage message={REFUSED} onDismiss={onDismiss} />);

    wait(60_000);
    expect(onDismiss).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Dismiss" }));
    expect(onDismiss).toHaveBeenCalledOnce();
  });
});

describe("once its button has been answered from the keyboard", () => {
  async function answer(onDismiss: () => void, returnFocus?: () => HTMLElement | null) {
    const shared = { onDismiss, returnFocus };
    const { rerender } = render(<MoveMessage message={moved()} {...shared} />);
    act(() => {
      screen.getByRole("button", { name: "Undo" }).focus();
    });

    rerender(<MoveMessage message={{ ...moved(), action: null }} {...shared} />);
    await act(async () => {
      await Promise.resolve();
    });
  }

  it("gives focus to what it was about", async () => {
    const row = document.createElement("button");
    document.body.append(row);

    await answer(vi.fn(), () => row);

    expect(document.activeElement).toBe(row);
    row.remove();
  });

  it("does not go on waiting for somebody who has left", async () => {
    const onDismiss = vi.fn();
    await answer(onDismiss);

    wait(10_500);

    expect(onDismiss).toHaveBeenCalledOnce();
  });
});

describe("undoing from the keyboard", () => {
  it("answers to the shortcut the button names", () => {
    const run = vi.fn();
    render(<MoveMessage message={moved(run)} onDismiss={vi.fn()} />);

    fireEvent.keyDown(document.body, { key: "z", ctrlKey: true });

    expect(run).toHaveBeenCalledOnce();
  });

  it("does nothing once there is nothing to undo", () => {
    const run = vi.fn();
    const { rerender } = render(<MoveMessage message={moved(run)} onDismiss={vi.fn()} />);

    rerender(<MoveMessage message={{ ...moved(run), answering: true }} onDismiss={vi.fn()} />);
    fireEvent.keyDown(document.body, { key: "z", ctrlKey: true });
    rerender(<MoveMessage message={null} onDismiss={vi.fn()} />);
    fireEvent.keyDown(document.body, { key: "z", ctrlKey: true });

    expect(run).not.toHaveBeenCalled();
  });

  it("leaves a field its own undo, and redo alone", () => {
    const run = vi.fn();
    render(
      <>
        <input aria-label="Notes" />
        <MoveMessage message={moved(run)} onDismiss={vi.fn()} />
      </>,
    );

    fireEvent.keyDown(screen.getByLabelText("Notes"), { key: "z", ctrlKey: true });
    fireEvent.keyDown(document.body, { key: "Z", ctrlKey: true, shiftKey: true });

    expect(run).not.toHaveBeenCalled();
  });
});

it("keeps both live regions in the page when there is nothing to say", () => {
  // One added along with its first sentence is one a screen reader was not
  // listening to when it was said.
  render(<MoveMessage message={null} onDismiss={vi.fn()} />);

  expect(screen.getByRole("status").textContent).toBe("");
  expect(screen.getByRole("alert").textContent).toBe("");
});

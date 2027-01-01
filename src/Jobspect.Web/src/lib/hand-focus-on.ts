import type { RefCallback } from "react";

/**
 * A ref for a control that may be taken off the page while it has focus.
 *
 * The browser answers that by putting focus back at the top of the document, which on a
 * keyboard is a long way from the work. `next` finds where it belongs instead, once the
 * page has changed, and is not asked if focus has already gone somewhere on purpose.
 *
 * Only a keyboard is taken to see where it landed. Under a pointer the page holds still.
 */
export function handFocusOn(
  next: (byKeyboard: boolean) => HTMLElement | null | undefined,
): RefCallback<HTMLElement> {
  return (control) => () => {
    if (control === null || document.activeElement !== control) return;
    const byKeyboard = control.matches(":focus-visible");

    // React lets go of a ref before it takes the element away, so nothing has changed yet.
    queueMicrotask(() => {
      if (document.activeElement !== null && document.activeElement !== document.body) return;

      next(byKeyboard)?.focus({ preventScroll: !byKeyboard });
    });
  };
}

import type { RefCallback, RefObject } from "react";

/**
 * A ref for a control that may be taken off the page while it has focus.
 *
 * The browser answers that by putting focus back at the top of the document, which on a
 * keyboard is a long way from the work. `next` finds where it belongs instead, once the
 * page has changed, and is not asked if focus has already gone somewhere on purpose.
 *
 * For a group of controls too, when they all go together.
 *
 * Only a keyboard is taken to see where it landed. Under a pointer the page holds still.
 *
 * @param overlay A menu of the control's, which is drawn elsewhere on the page and goes
 * with it. It cannot do this for itself: it is off the page before its own ref is let go.
 */
export function handFocusOn(
  next: (byKeyboard: boolean) => HTMLElement | null | undefined,
  overlay?: RefObject<HTMLElement | null>,
): RefCallback<HTMLElement> {
  return (control) => () => {
    const focused = document.activeElement;
    if (control === null || focused === null) return;
    if (!control.contains(focused) && overlay?.current?.contains(focused) !== true) return;
    const byKeyboard = focused.matches(":focus-visible");

    // React lets go of a ref before it takes the element away, so nothing has changed yet.
    queueMicrotask(() => {
      if (document.activeElement !== null && document.activeElement !== document.body) return;

      next(byKeyboard)?.focus({ preventScroll: !byKeyboard });
    });
  };
}

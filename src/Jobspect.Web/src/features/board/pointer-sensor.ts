import { PointerActivationConstraints, PointerSensor } from "@dnd-kit/dom";

/**
 * What starts a drag: a mouse, pressed anywhere on a card but its menu, once it has
 * moved.
 *
 * Moved rather than held. The card is also a link, and dnd-kit's default starts a
 * drag after a fifth of a second of holding still, which is a slow click.
 *
 * Not a finger. Every column but one is off a phone's screen, so a card had to be
 * held against the edge of it until the board scrolled round, and a press that may
 * be a scroll, a tap or a drag is a press nobody can predict. The menu is what a
 * finger uses.
 */
export const cardPointerSensor = PointerSensor.configure({
  activationConstraints: [new PointerActivationConstraints.Distance({ value: 5 })],
  preventActivation: (event) =>
    event.pointerType !== "mouse" ||
    (event.target instanceof Element && event.target.closest("button") !== null),
});

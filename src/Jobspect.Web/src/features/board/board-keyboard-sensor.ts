import { KeyboardSensor } from "@dnd-kit/dom";

import { nextTargetInDirection, type Direction, type TargetRect } from "./keyboard";

/**
 * The keyboard drag, moving between targets rather than by pixels.
 *
 * dnd-kit's own `KeyboardSensor` nudges the drag by a fixed offset - ten pixels
 * per arrow press, fifty with shift held - which is the right default for a
 * sortable list of rows and no use at all on a board four columns wide. Crossing
 * this one takes sixty-odd presses.
 *
 * So `handleMove` is the only thing overridden. Lifting, dropping, cancelling and
 * suspending the auto-scroller are all inherited, and the activation constraint
 * that requires the press to have landed on the grip comes with them.
 */
export class BoardKeyboardSensor extends KeyboardSensor {
  handleMove(direction: Direction, event: KeyboardEvent) {
    const { dragOperation, registry, actions, collisionObserver } = this.manager;
    const { source, position } = dragOperation;

    const from = position.current;
    if (!source || !from) return;

    // Measured here rather than read off `droppable.shape`, which dnd-kit keeps
    // only while the target can be seen. Below `lg` most of the board cannot be,
    // and a walk over the shapes stopped at the edge of the screen.
    //
    // The move rules are still stated once, in `drag.ts`: `accepts` is their
    // consequence, so the card's own column simply is not in this list.
    const candidates: TargetRect[] = [];
    const elements = new Map<string, Element>();

    for (const droppable of registry.droppables.value) {
      const { element } = droppable;
      if (droppable.disabled || !element || !droppable.accepts(source)) continue;

      const id = String(droppable.id);
      const { left, right, top, bottom } = element.getBoundingClientRect();

      candidates.push({
        id,
        left,
        right,
        top,
        bottom,
        centre: { x: (left + right) / 2, y: (top + bottom) / 2 },
      });
      elements.set(id, element);
    }

    const next = nextTargetInDirection(from, candidates, direction);
    const element = next === null ? undefined : elements.get(next.id);
    if (next === null || element === undefined) return;

    event.preventDefault();

    // Scrolled into view before the coordinates are read, not after. The sensor
    // suspends the auto-scroller for the whole of a keyboard drag, and below `lg`
    // the board scrolls sideways - so without this a card moves to a column that
    // is off the right edge and the screen never follows it.
    revealSideways(element);

    // Across, and never up or down. A long column's middle is screens away from
    // the card, and every target already spans the height the card is at.
    const { left, width } = element.getBoundingClientRect();
    actions.move({ event, to: { x: left + width / 2, y: from.y } });

    // Named rather than left to collision detection, which would have to work out
    // from the coordinates what is already known here - and cannot, after a
    // scroll. It judges against where the columns were, and it ignores a new
    // answer for a point it has judged before, which on a narrow screen is every
    // press: the scroll brings each column to where the last one was. dnd-kit
    // turns it back on as the next drag starts.
    collisionObserver.disable();
    void actions.setDropTarget(next.id);
  }
}

/**
 * `scrollIntoView` on one axis, which it has no way to ask for: a column taller
 * than the screen would take the page with it on the first press.
 */
function revealSideways(element: Element) {
  const scroller = element.parentElement;
  if (scroller === null) return;

  const box = element.getBoundingClientRect();
  const view = scroller.getBoundingClientRect();

  if (box.left < view.left || box.width > view.width) scroller.scrollLeft += box.left - view.left;
  else if (box.right > view.right) scroller.scrollLeft += box.right - view.right;
}

/**
 * Registered as a descriptor rather than through `configure`, which is a trap
 * here.
 *
 * `Sensor.configure` is a static built by `configurator(KeyboardSensor)`, and
 * that closes over the class it was made for. A subclass inherits the static but
 * not the closure, so `BoardKeyboardSensor.configure({⬦})` registers the **base**
 * sensor - quietly, with the override above gone and the pixel nudging back.
 */
export const boardKeyboardSensor = {
  plugin: BoardKeyboardSensor,
  options: {
    keyboardCodes: {
      start: ["Space", "Enter"],
      // Tab is deliberately not here. dnd-kit's default ends the drag on it,
      // which means tabbing away from a lifted card commits a pipeline
      // transition - and tab is the key people press to leave something alone.
      end: ["Space", "Enter"],
      cancel: ["Escape", "Tab"],
      up: ["ArrowUp"],
      down: ["ArrowDown"],
      left: ["ArrowLeft"],
      right: ["ArrowRight"],
    },
  },
};

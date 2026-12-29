/** On the link of every card, which is what the arrow keys go between. */
export const CARD_LINK = "data-card-link";

/**
 * Where an arrow key goes from a card: up and down its column, and across to the card
 * the next column was left on.
 *
 * A card has two things to stop at, and a board has a hundred cards. Without this
 * the first offer was sixty presses of Tab away. Only one card in each column is a
 * stop now, and the arrows are what reach the others.
 *
 * Null when the key is not one of these, when it was not pressed on a card, or when
 * there is nothing further that way, which leaves the key to scroll the page. A menu
 * button is not a card: its arrows open the menu.
 *
 * Read off the page rather than off the board's data, because where a card is on the
 * screen is the question.
 */
export function cardBeside(board: HTMLElement, from: EventTarget, key: string): HTMLElement | null {
  if (!(from instanceof HTMLElement) || !from.hasAttribute(CARD_LINK)) return null;

  const columns = [...board.children].map((column) => [
    ...column.querySelectorAll<HTMLElement>(`[${CARD_LINK}]`),
  ]);
  const at = columns.findIndex((cards) => cards.includes(from));
  const cards = columns[at];
  if (cards === undefined) return null;

  const resting = (cards: HTMLElement[]) => cards.find((card) => card.tabIndex === 0) ?? cards[0];

  switch (key) {
    case "ArrowUp":
      return cards[cards.indexOf(from) - 1] ?? null;
    case "ArrowDown":
      return cards[cards.indexOf(from) + 1] ?? null;
    case "Home":
      return cards[0] ?? null;
    case "End":
      return cards.at(-1) ?? null;
    case "ArrowLeft":
      return resting(columns.slice(0, at).findLast((column) => column.length > 0) ?? []) ?? null;
    case "ArrowRight":
      return resting(columns.slice(at + 1).find((column) => column.length > 0) ?? []) ?? null;
    default:
      return null;
  }
}

/** On the link of every row, which is what the arrow keys go between, by its id. */
export const ROW_LINK = "data-row-link";
/** On the menu button of every row, by the same id. */
export const ROW_MENU = "data-row-menu";

/** The link that opens a row, by its id, or the one the keyboard would stop at first. */
export function rowLink(rowId?: string): HTMLElement | null {
  return rowId === undefined
    ? (document.querySelector<HTMLElement>(`[${ROW_LINK}][tabindex="0"]`) ??
        document.querySelector<HTMLElement>(`[${ROW_LINK}]`))
    : document.querySelector<HTMLElement>(`[${ROW_LINK}="${rowId}"]`);
}

export function rowMenu(rowId: string): HTMLElement | null {
  return document.querySelector<HTMLElement>(`[${ROW_MENU}="${rowId}"]`);
}

/**
 * Where an arrow key goes from a row: up and down the list, and across to the row's own
 * menu and back.
 *
 * A row has two things to stop at and a list may have a hundred rows, so only one of
 * them is a stop for Tab and these are what reach the others. Null when there is nothing
 * that way, which leaves the key to scroll the page. The arrows up and down open a menu
 * from its button, as they do everywhere, so they go between rows from the link alone.
 */
export function rowBeside(list: HTMLElement, from: EventTarget, key: string): HTMLElement | null {
  if (!(from instanceof HTMLElement)) return null;

  const menuOf = from.getAttribute(ROW_MENU);
  if (menuOf !== null) return key === "ArrowLeft" ? rowLink(menuOf) : null;

  const id = from.getAttribute(ROW_LINK);
  if (id === null) return null;

  const links = [...list.querySelectorAll<HTMLElement>(`[${ROW_LINK}]`)];
  const at = links.indexOf(from);

  switch (key) {
    case "ArrowUp":
      return links[at - 1] ?? null;
    case "ArrowDown":
      return links[at + 1] ?? null;
    case "Home":
      return links[0] ?? null;
    case "End":
      return links.at(-1) ?? null;
    case "ArrowRight":
      return rowMenu(id);
    default:
      return null;
  }
}

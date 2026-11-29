// Slot tiles and slot grids (spec §10), shared by the character page and the item sheet. Every
// text from the file goes in with textContent only. Until Phase 7 a tile shows the item's
// initials instead of its icon (spec §6.10).

import { element } from "../dom.js";
import { itemInitials } from "../items.js";

/** @typedef {import("../types.js").Item} Item */

/**
 * A slot with an item is a button that opens the item sheet; an empty slot is a dimmed square
 * that screen readers skip.
 * @param {Item | null} item
 * @param {(item: Item) => void} onOpen
 * @returns {HTMLElement}
 */
export function slotElement(item, onOpen) {
  if (item === null) {
    const empty = element("span");
    empty.className = "slot empty";
    empty.setAttribute("aria-hidden", "true");
    return empty;
  }
  const button = element("button");
  button.type = "button";
  button.className = "slot";
  if (item.quality !== undefined) button.dataset.quality = String(item.quality);
  button.setAttribute("aria-label", `${item.count}× ${item.name}`);
  button.append(...tileFace(item));
  button.addEventListener("click", () => onOpen(item));
  return button;
}

/**
 * A tile that looks like a slot but isn't a button, for the item sheet. Screen readers skip it,
 * because the sheet says the name and count in words.
 * @param {Item} item
 * @returns {HTMLSpanElement}
 */
export function itemTile(item) {
  const tile = element("span");
  tile.className = "slot";
  if (item.quality !== undefined) tile.dataset.quality = String(item.quality);
  tile.setAttribute("aria-hidden", "true");
  tile.append(...tileFace(item));
  return tile;
}

/**
 * @param {(Item | null)[]} slots
 * @param {(item: Item) => void} onOpen
 * @returns {HTMLDivElement} `<div class="slots">` with one tile per slot, in order
 */
export function slotGrid(slots, onOpen) {
  const grid = element("div");
  grid.className = "slots";
  grid.append(...slots.map((slot) => slotElement(slot, onOpen)));
  return grid;
}

/**
 * What a tile shows: the initials, and the stack count when it is more than 1. Both are hidden
 * from screen readers, because the tile's label already says them.
 * @param {Item} item
 * @returns {HTMLSpanElement[]}
 */
function tileFace(item) {
  const initials = element("span", itemInitials(item.name));
  initials.className = "initials";
  initials.setAttribute("aria-hidden", "true");
  if (item.count <= 1) return [initials];
  const count = element("span", String(item.count));
  count.className = "count";
  count.setAttribute("aria-hidden", "true");
  return [initials, count];
}

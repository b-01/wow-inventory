// Slot tiles and slot grids (spec §10), shared by the character page, the search and the item
// sheet. Every text from the file goes in with textContent only. A tile shows the item's initials
// until showIcons puts Wowhead's icon over them, and again if the icon can't be loaded
// (spec §6.10).

import { element } from "../dom.js";
import { itemInitials } from "../items.js";
import { iconUrl } from "../wowhead.js";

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
  button.dataset.itemId = String(item.itemId);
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
  tile.dataset.itemId = String(item.itemId);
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
 * Icon addresses that failed to load since the page loaded. They aren't asked for again until
 * the page is loaded again, so a blocked image server isn't asked once per drawn tile.
 * @type {Set<string>}
 */
const failedIcons = new Set();

/**
 * Puts Wowhead's icon on each tile in `root` that has none yet and whose icon is known. A tile
 * marked `data-icon-size="large"` gets the large icon, any other the medium one. An icon that
 * fails to load is removed again, so the initials show.
 * @param {ParentNode} root
 * @param {(itemId: number) => string | undefined} iconOf the icon name Wowhead gave for the item
 * @returns {number[]} the items whose tiles are still without an icon, each once, in page order
 */
export function showIcons(root, iconOf) {
  /** @type {Set<number>} */
  const without = new Set();
  for (const tile of root.querySelectorAll(".slot[data-item-id]")) {
    if (!(tile instanceof HTMLElement) || tile.querySelector(".icon") !== null) continue;
    const itemId = Number(tile.dataset.itemId);
    const icon = iconOf(itemId);
    const src = icon === undefined
      ? undefined
      : iconUrl(icon, tile.dataset.iconSize === "large" ? "large" : "medium");
    if (src === undefined || failedIcons.has(src)) {
      without.add(itemId);
      continue;
    }
    const image = element("img");
    image.className = "icon";
    image.alt = "";
    image.addEventListener("error", () => {
      failedIcons.add(src);
      image.remove();
    });
    image.src = src;
    tile.prepend(image);
  }
  return [...without];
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

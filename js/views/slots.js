// Slot tiles and slot grids (spec §10), shared by the character page, the search and the item
// sheet. Every text from the file goes in with textContent only. A tile shows the item's initials
// until showIcons puts Wowhead's icon over them, and again if the icon can't be loaded
// (spec §6.10).

import { element } from "../dom.js";
import { itemInitials } from "../items.js";
import { parseItemVariant } from "../syndicator.js";
import { iconUrl, itemPageUrl, itemVariantParams } from "../wowhead.js";

/** @typedef {import("../types.js").Item} Item */

/**
 * A slot with an item works as a button that opens the item sheet; an empty slot is a dimmed
 * square that screen readers skip. The button is a link to the item's Wowhead page, because
 * Wowhead's tooltip script only shows tooltips on links (spec §6.10). The link's `data-wowhead`
 * gives the script the item's suffix and enchant, so the tooltip has this copy's stats. A click,
 * Enter or Space opens the sheet and stays on the site; a middle-click opens Wowhead in a new tab.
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
  const link = element("a");
  link.className = "slot";
  link.href = itemPageUrl(item.itemId);
  const variant = itemVariantParams(parseItemVariant(item.link));
  if (variant !== "") link.dataset.wowhead = variant;
  link.setAttribute("role", "button");
  link.dataset.itemId = String(item.itemId);
  if (item.quality !== undefined) link.dataset.quality = String(item.quality);
  link.setAttribute("aria-label", `${item.count}× ${item.name}`);
  link.append(...tileFace(item));
  // Enter on a link already gives a click.
  link.addEventListener("click", (event) => {
    event.preventDefault();
    onOpen(item);
  });
  link.addEventListener("keydown", (event) => {
    if (event.key !== " ") return;
    // Space would scroll the page.
    event.preventDefault();
    onOpen(item);
  });
  return link;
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
 * @param {number} [onlyItemId] only this item's tiles, for example when its data just arrived
 * @returns {number[]} the items whose tiles are still without an icon, each once, in page order
 */
export function showIcons(root, iconOf, onlyItemId) {
  /** @type {Set<number>} */
  const without = new Set();
  const tiles = onlyItemId === undefined
    ? ".slot[data-item-id]"
    : `.slot[data-item-id="${onlyItemId}"]`;
  for (const tile of root.querySelectorAll(tiles)) {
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

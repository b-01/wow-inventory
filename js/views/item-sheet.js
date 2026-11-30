// The item sheet (spec §6.5): a dialog with the item's name and quality, its stats from Wowhead,
// how many are in the slot that was clicked, where the account has it, and a link to Wowhead.
// Every text from the file or from Wowhead goes in with textContent only. <dialog> closes on
// Escape and gives the focus back to the tile that opened it by itself.

import { byId, element, withClass } from "../dom.js";
import { qualityName } from "../items.js";
import { placeText } from "../search.js";
import { itemPageUrl } from "../wowhead.js";
import { itemTile } from "./slots.js";

/** @typedef {import("../types.js").Item} Item */
/** @typedef {import("../search.js").Place} Place */

/**
 * What the sheet shows of the item's stats: the lines Wowhead gave, or a note while they load,
 * when they couldn't be loaded, or when Wowhead is turned off in Settings. An empty list shows
 * nothing.
 * @typedef {string[] | "loading" | "failed" | "off"} ItemStats
 */

const STATS_NOTES = {
  loading: "Loading stats from Wowhead…",
  failed: "Couldn't load the stats from Wowhead.",
  off: "Turn on Wowhead in Settings to see the stats.",
};

/**
 * The item the sheet was last filled for, so stats that arrive late go on no other sheet.
 * @type {Item | null}
 */
let shownItem = null;

/**
 * @param {HTMLElement} box the sheet's `.stats`
 * @param {ItemStats} stats
 */
function fillStats(box, stats) {
  if (typeof stats === "string") {
    box.replaceChildren(withClass(element("p", STATS_NOTES[stats]), "stats-note"));
  } else {
    const list = element("ul");
    list.append(...stats.map((line) => element("li", line)));
    box.replaceChildren(list);
  }
  box.hidden = Array.isArray(stats) && stats.length === 0;
}

/**
 * Fills `#item-sheet` for the item and opens it.
 * @param {Item} item the item in the slot that was clicked
 * @param {{ total: number, places: Place[] }} where from itemPlaces
 * @param {ItemStats} stats what to show until showItemStats has the stats
 */
export function openItemSheet(item, where, stats) {
  const sheet = byId("item-sheet", HTMLDialogElement);

  const name = withClass(element("h2", item.name), "item-name");
  name.id = "item-sheet-name";
  // Focus can be put on the name, but Tab skips it.
  name.tabIndex = -1;
  if (item.quality !== undefined) name.dataset.quality = String(item.quality);
  const tile = itemTile(item);
  tile.dataset.iconSize = "large";
  /** @type {HTMLElement[]} */
  const children = [tile, name];
  const quality = qualityName(item.quality);
  if (quality !== "") children.push(withClass(element("p", quality), "quality"));
  const statsBox = withClass(element("div"), "stats");
  fillStats(statsBox, stats);
  children.push(statsBox);

  const places = withClass(element("ul"), "places");
  places.append(...where.places.map((place) => element("li", placeText(place))));
  const wowhead = withClass(element("a", "Open on Wowhead"), "wowhead");
  wowhead.href = itemPageUrl(item.itemId);
  wowhead.target = "_blank";
  wowhead.rel = "noopener";
  const close = element("form");
  close.method = "dialog";
  close.append(element("button", "Close"));

  children.push(
    withClass(element("p", `In this slot: ${item.count}`), "slot-count"),
    withClass(element("p", `On the account: ${where.total}`), "total"),
    places,
    wowhead,
    close,
  );
  sheet.replaceChildren(...children);
  shownItem = item;
  if (!sheet.open) sheet.showModal();
  // showModal() focuses the Wowhead link, the first thing that takes focus. On a phone with a
  // long list of places, that scrolls the name out of sight, so the focus starts on the name.
  name.focus();
}

/**
 * Shows the item's stats, if the sheet still shows that item. The sheet may be closed.
 * @param {Item} item the item openItemSheet was given
 * @param {ItemStats} stats
 */
export function showItemStats(item, stats) {
  const box = byId("item-sheet", HTMLDialogElement).querySelector(".stats");
  if (item === shownItem && box instanceof HTMLElement) fillStats(box, stats);
}

/**
 * Makes a click or tap outside the sheet close it. Call once at start-up. A click on the dark
 * backdrop has the dialog itself as its target, the same as a click on the sheet's padding, so
 * the click's point is checked against the sheet's box instead. The press must be outside too:
 * dragging a text selection from the sheet onto the backdrop also ends in such a click.
 */
export function setupItemSheet() {
  const sheet = byId("item-sheet", HTMLDialogElement);
  /** @param {MouseEvent} event */
  const onBackdrop = (event) => {
    if (event.target !== sheet) return false;
    const box = sheet.getBoundingClientRect();
    return event.clientX < box.left || event.clientX > box.right ||
      event.clientY < box.top || event.clientY > box.bottom;
  };
  let pressedOnBackdrop = false;
  sheet.addEventListener("pointerdown", (event) => {
    pressedOnBackdrop = onBackdrop(event);
  });
  sheet.addEventListener("click", (event) => {
    if (pressedOnBackdrop && onBackdrop(event)) sheet.close();
  });
}

/** Closes the sheet. Its text stays until the next item, or until clearItemSheet. */
export function closeItemSheet() {
  byId("item-sheet", HTMLDialogElement).close();
}

/** Closes and empties the sheet, so nothing from an old file stays on the page. */
export function clearItemSheet() {
  const sheet = byId("item-sheet", HTMLDialogElement);
  sheet.close();
  sheet.replaceChildren();
  shownItem = null;
}

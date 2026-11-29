// The search page (spec §6.9): a status line, the place and quality chips and the sort, then one
// result per item with its total on the account and a breakdown that opens. search.js finds the
// results; this file only draws them, and puts every text from the file in with textContent only.

import { byId, element, withClass } from "../dom.js";
import { qualityName } from "../items.js";
import { PLACE_KINDS, placeText } from "../search.js";
import { itemTile } from "./slots.js";

/** @typedef {import("../search.js").SearchRequest} SearchRequest */
/** @typedef {import("../search.js").SearchResult} SearchResult */
/** @typedef {import("../search.js").PlaceKind} PlaceKind */
/** @typedef {import("../search.js").ResultSort} ResultSort */

/**
 * What the page asks app.js to do.
 * @typedef {object} SearchActions
 * @property {(request: SearchRequest) => void} onChange a chip or sort button was pressed
 */

/** @typedef {{ kinds: PlaceKind[], qualities: number[] }} SearchChips */

const HINT = "Search all characters, e.g. 'linen'";

/** @type {Record<PlaceKind, string>} */
const KIND_NAMES = {
  bags: "Bags",
  bank: "Bank",
  equipped: "Equipped",
  mail: "Mail",
  guild: "Guild bank",
};

/** @type {[ResultSort, string][]} */
const SORTS = [["name", "Name"], ["total", "Total"]];

/**
 * Fills `#search`. The heading and the status line stay in the page, so screen readers hear each
 * new count; everything below them is drawn again. The chips and the sort only show once
 * something is typed. A breakdown that was open stays open while its item is still found.
 * @param {SearchRequest} request
 * @param {SearchResult[]} results from searchItems
 * @param {SearchChips} chips from searchChips
 * @param {SearchActions} actions
 */
export function renderSearch(request, results, chips, actions) {
  byId("search-status", HTMLElement).textContent = statusText(request.query, results.length);
  const box = byId("search-results", HTMLElement);
  const open = new Set(
    [...box.querySelectorAll("li.result > details[open]")]
      .map((details) => details.parentElement?.dataset.itemId),
  );
  const list = element("ul");
  list.id = "results";
  list.append(...results.map((result) => resultItem(result, open.has(String(result.item.itemId)))));
  /** @type {HTMLElement[]} */
  const children = [];
  if (request.query.trim() !== "") children.push(filters(request, chips, actions.onChange));
  children.push(list);
  box.replaceChildren(...children);
}

/** Empties the search page, so nothing from an old file stays on the page. */
export function clearSearch() {
  byId("search-status", HTMLElement).textContent = "";
  byId("search-results", HTMLElement).replaceChildren();
}

/**
 * `<div id="search-filters">`: the Places and Quality rows, then the sort. A row shows the chips
 * the account has, plus every pressed one, so a chip from an old address can always be turned
 * off. A row without chips is left out.
 * @param {SearchRequest} request
 * @param {SearchChips} chips
 * @param {(request: SearchRequest) => void} onChange
 * @returns {HTMLDivElement}
 */
function filters(request, chips, onChange) {
  const kinds = PLACE_KINDS.filter((kind) =>
    chips.kinds.includes(kind) || request.kinds.includes(kind)
  );
  const qualities = [...new Set([...chips.qualities, ...request.qualities])]
    .sort((a, b) => a - b);

  const places = kinds.map((kind) => {
    const pressed = request.kinds.includes(kind);
    return chip(KIND_NAMES[kind], "data-kind", kind, pressed, () => {
      // PLACE_KINDS keeps the kinds in chip order, as in the address.
      const next = PLACE_KINDS.filter((known) =>
        known === kind ? !pressed : request.kinds.includes(known)
      );
      onChange({ ...request, kinds: next });
    });
  });
  const quality = qualities.map((value) => {
    const pressed = request.qualities.includes(value);
    return chip(qualityName(value), "data-quality", String(value), pressed, () => {
      const next = pressed
        ? request.qualities.filter((known) => known !== value)
        : [...request.qualities, value].sort((a, b) => a - b);
      onChange({ ...request, qualities: next });
    });
  });

  const sort = element("p", "Sort by ");
  sort.id = "search-sort";
  SORTS.forEach(([value, text], index) => {
    if (index > 0) sort.append(" ");
    sort.append(
      toggleButton(text, "data-sort", value, request.sort === value, () => {
        onChange({ ...request, sort: value });
      }),
    );
  });

  const box = element("div");
  box.id = "search-filters";
  if (places.length > 0) box.append(chipRow("Places", places));
  if (quality.length > 0) box.append(chipRow("Quality", quality));
  box.append(sort);
  return box;
}

/**
 * @param {string} label the row's name for screen readers, e.g. "Places"
 * @param {HTMLButtonElement[]} buttons
 * @returns {HTMLDivElement}
 */
function chipRow(label, buttons) {
  const row = withClass(element("div"), "chips");
  row.setAttribute("role", "group");
  row.setAttribute("aria-label", label);
  row.append(...buttons);
  return row;
}

/**
 * @param {string} text
 * @param {string} attribute e.g. "data-kind"
 * @param {string} value
 * @param {boolean} pressed
 * @param {() => void} onPress
 * @returns {HTMLButtonElement}
 */
function chip(text, attribute, value, pressed, onPress) {
  return withClass(toggleButton(text, attribute, value, pressed, onPress), "chip");
}

/**
 * A button with `aria-pressed`. Pressing it draws the page again, so the pressed button is a new
 * element; the focus moves to it, so keyboard users stay where they were. A chip that is gone
 * after the press, like a turned-off chip the account doesn't have, can't keep the focus.
 * @param {string} text
 * @param {string} attribute a data attribute that tells the button apart, e.g. "data-kind"
 * @param {string} value
 * @param {boolean} pressed
 * @param {() => void} onPress
 * @returns {HTMLButtonElement}
 */
function toggleButton(text, attribute, value, pressed, onPress) {
  const button = element("button", text);
  button.type = "button";
  button.setAttribute(attribute, value);
  button.setAttribute("aria-pressed", String(pressed));
  button.addEventListener("click", () => {
    onPress();
    const again = byId("search", HTMLElement).querySelector(`button[${attribute}="${value}"]`);
    if (again instanceof HTMLButtonElement) again.focus();
  });
  return button;
}

/**
 * @param {string} query as typed
 * @param {number} count
 * @returns {string}
 */
function statusText(query, count) {
  const trimmed = query.trim();
  if (trimmed === "") return HINT;
  if (count === 0) return `Nothing found for "${trimmed}".`;
  return count === 1 ? "1 item" : `${count} items`;
}

/**
 * `<li class="result">` holding a `<details>`: the summary shows the tile, the name and the
 * total, and opening it shows where the item is. The breakdown's lines are only built when it
 * opens: a big account has thousands of them, and each redraw would build them all.
 * @param {SearchResult} result
 * @param {boolean} open whether the breakdown starts open
 * @returns {HTMLLIElement}
 */
function resultItem({ item, total, places }, open) {
  const name = withClass(element("span", item.name), "item-name");
  if (item.quality !== undefined) name.dataset.quality = String(item.quality);
  const summary = element("summary");
  // The tile shows no stack count: one stack's count next to the total would only confuse.
  summary.append(
    itemTile({ ...item, count: 1 }),
    name,
    withClass(element("span", `×${total}`), "result-total"),
  );
  const breakdown = withClass(element("ul"), "places");
  let built = false;
  const build = () => {
    if (built) return;
    built = true;
    breakdown.append(...places.map((place) => element("li", placeText(place))));
  };
  const details = element("details");
  details.addEventListener("toggle", () => {
    if (details.open) build();
  });
  // A breakdown that was open before the redraw shows its lines at once.
  if (open) build();
  details.open = open;
  details.append(summary, breakdown);
  const row = withClass(element("li"), "result");
  row.dataset.itemId = String(item.itemId);
  row.append(details);
  return row;
}

// The search page (spec §6.9): a status line, then one result per item with its total on the
// account and a breakdown that opens. search.js finds the results; this file only draws them,
// and puts every text from the file in with textContent only.

import { byId, element, withClass } from "../dom.js";
import { placeText } from "../search.js";
import { itemTile } from "./slots.js";

/** @typedef {import("../search.js").SearchRequest} SearchRequest */
/** @typedef {import("../search.js").SearchResult} SearchResult */
/** @typedef {import("../search.js").PlaceKind} PlaceKind */

/**
 * What the page asks app.js to do.
 * @typedef {object} SearchActions
 * @property {(request: SearchRequest) => void} onChange a chip or sort button was pressed
 */

/** @typedef {{ kinds: PlaceKind[], qualities: number[] }} SearchChips */

const HINT = "Search all characters, e.g. 'linen'";

/**
 * Fills `#search`. The heading and the status line stay in the page, so screen readers hear each
 * new count; everything below them is drawn again.
 * @param {SearchRequest} request
 * @param {SearchResult[]} results from searchItems
 * @param {SearchChips} _chips from searchChips
 * @param {SearchActions} _actions
 */
export function renderSearch(request, results, _chips, _actions) {
  byId("search-status", HTMLElement).textContent = statusText(request.query, results.length);
  const list = element("ul");
  list.id = "results";
  list.append(...results.map(resultItem));
  byId("search-results", HTMLElement).replaceChildren(list);
}

/** Empties the search page, so nothing from an old file stays on the page. */
export function clearSearch() {
  byId("search-status", HTMLElement).textContent = "";
  byId("search-results", HTMLElement).replaceChildren();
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
 * total, and opening it shows where the item is.
 * @param {SearchResult} result
 * @returns {HTMLLIElement}
 */
function resultItem({ item, total, places }) {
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
  breakdown.append(...places.map((place) => element("li", placeText(place))));
  const details = element("details");
  details.append(summary, breakdown);
  const row = withClass(element("li"), "result");
  row.append(details);
  return row;
}

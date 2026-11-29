// Finds where items are on the account (spec §6.9): which character or guild has them, in which
// place, and how many. The item sheet uses itemPlaces for one item; the search page uses
// searchItems and searchChips. All three walk the account the same way, so the sheet and the
// search always agree.

import { qualityName } from "./items.js";

/** @typedef {import("./types.js").Snapshot} Snapshot */
/** @typedef {import("./types.js").Container} Container */
/** @typedef {import("./types.js").Item} Item */
/** @typedef {import("./settings.js").Settings} Settings */

/** @typedef {"bags" | "bank" | "equipped" | "mail" | "guild"} PlaceKind */

/** @typedef {{ owner: string, kind: PlaceKind, place: string, count: number }} Place */

/** @typedef {"name" | "total"} ResultSort */

/**
 * Everything the search page shows results for. The address holds it (spec §9.3).
 * @typedef {object} SearchRequest
 * @property {string} query as typed; matching trims it
 * @property {PlaceKind[]} kinds only places of these kinds; none means every place
 * @property {number[]} qualities only items of these qualities; none means any quality
 * @property {ResultSort} sort
 */

/** @typedef {{ item: Item, total: number, places: Place[] }} SearchResult */

/** Every kind of place, in the order the account is walked and the chips show. */
/** @type {readonly PlaceKind[]} */
export const PLACE_KINDS = Object.freeze(["bags", "bank", "equipped", "mail", "guild"]);

/** The search page before anything is typed. @type {Readonly<SearchRequest>} */
export const EMPTY_SEARCH = Object.freeze({ query: "", kinds: [], qualities: [], sort: "name" });

/**
 * @callback PlaceVisitor
 * @param {string} owner a character's or guild's name
 * @param {PlaceKind} kind
 * @param {string} place e.g. "Bags" or "Guild bank: Mats"
 * @param {(Item | null)[]} items
 * @returns {void}
 */

/**
 * Characters come first, in the snapshot's order, each with Bags, Bank, Equipped and Mail.
 * Guilds follow, with one place per bank tab. Places without the item are left out, and so are
 * hidden characters unless `settings.showHidden` is on, as on the Overview.
 * @param {Snapshot} snapshot
 * @param {Settings} settings
 * @param {number} itemId
 * @returns {{ total: number, places: Place[] }}
 */
export function itemPlaces(snapshot, settings, itemId) {
  /** @type {Place[]} */
  const places = [];
  eachPlace(snapshot, settings, (owner, kind, place, items) => {
    const count = items.reduce(
      (sum, item) => item !== null && item.itemId === itemId ? sum + item.count : sum,
      0,
    );
    if (count > 0) places.push({ owner, kind, place, count });
  });
  return { total: places.reduce((sum, place) => sum + place.count, 0), places };
}

/**
 * One line of a breakdown, the same in the item sheet and the search results.
 * @param {Place} place
 * @returns {string} e.g. "Bravo Test · Bags: 37"
 */
export function placeText({ owner, place, count }) {
  return `${owner} · ${place}: ${count}`;
}

/**
 * Finds the items the request asks for, one result per item ID. A result shows the first item
 * with that ID whose name matched (or the first with that ID for an `id:` search), and counts
 * every item with that ID in the places the request allows, like the item sheet does. So a
 * random-suffix twin ("of the Bear" and "of the Eagle" share an ID) is counted in the same result.
 * @param {Snapshot} snapshot
 * @param {Settings} settings
 * @param {SearchRequest} request
 * @returns {SearchResult[]} empty for an empty query
 */
export function searchItems(snapshot, settings, request) {
  const matches = itemMatcher(request.query);
  if (matches === null) return [];

  /** @type {Map<number, Item>} the first matching item of each item ID */
  const found = new Map();
  /** @type {Map<number, Place[]>} where each item ID is, matching or not */
  const placesById = new Map();
  eachPlace(snapshot, settings, (owner, kind, place, items) => {
    if (request.kinds.length > 0 && !request.kinds.includes(kind)) return;
    /** @type {Map<number, number>} */
    const counts = new Map();
    for (const item of items) {
      if (item === null) continue;
      counts.set(item.itemId, (counts.get(item.itemId) ?? 0) + item.count);
      if (!found.has(item.itemId) && matches(item)) found.set(item.itemId, item);
    }
    for (const [itemId, count] of counts) {
      const known = placesById.get(itemId);
      const entry = { owner, kind, place, count };
      if (known === undefined) placesById.set(itemId, [entry]);
      else known.push(entry);
    }
  });

  /** @type {SearchResult[]} */
  const results = [];
  for (const [itemId, item] of found) {
    if (request.qualities.length > 0) {
      if (item.quality === undefined || !request.qualities.includes(item.quality)) continue;
    }
    const places = placesById.get(itemId) ?? [];
    results.push({ item, total: places.reduce((sum, place) => sum + place.count, 0), places });
  }
  return results.sort(request.sort === "total" ? byTotal : byName);
}

/**
 * The place kinds and qualities that occur on the shown part of the account, so the search page
 * only offers chips that can find something. Qualities without a name (an odd file can have any
 * number) get no chip.
 * @param {Snapshot} snapshot
 * @param {Settings} settings
 * @returns {{ kinds: PlaceKind[], qualities: number[] }} kinds in chip order, qualities lowest
 *   first
 */
export function searchChips(snapshot, settings) {
  /** @type {Set<PlaceKind>} */
  const kinds = new Set();
  /** @type {Set<number>} */
  const qualities = new Set();
  eachPlace(snapshot, settings, (_owner, kind, _place, items) => {
    for (const item of items) {
      if (item === null) continue;
      kinds.add(kind);
      if (qualityName(item.quality) !== "") qualities.add(/** @type {number} */ (item.quality));
    }
  });
  return {
    kinds: PLACE_KINDS.filter((kind) => kinds.has(kind)),
    qualities: [...qualities].sort((a, b) => a - b),
  };
}

/**
 * The query is trimmed. `id:<digits>` (any case, spaces allowed after the colon) finds that exact
 * item ID; anything else is a case-insensitive part of the name, never a regular expression.
 * @param {string} query
 * @returns {((item: Item) => boolean) | null} null for an empty query
 */
function itemMatcher(query) {
  const trimmed = query.trim();
  if (trimmed === "") return null;
  const id = /^id:\s*(\d+)$/i.exec(trimmed);
  if (id !== null) {
    const itemId = Number(id[1]);
    return (item) => item.itemId === itemId;
  }
  const part = trimmed.toLowerCase();
  return (item) => item.name.toLowerCase().includes(part);
}

/**
 * A–Z like the Overview, then by item ID.
 * @param {SearchResult} a
 * @param {SearchResult} b
 */
function byName(a, b) {
  return a.item.name.localeCompare(b.item.name, "en") || a.item.itemId - b.item.itemId;
}

/**
 * Highest total first, then A–Z.
 * @param {SearchResult} a
 * @param {SearchResult} b
 */
function byTotal(a, b) {
  return b.total - a.total || a.item.name.localeCompare(b.item.name, "en");
}

/**
 * Calls `visit` for every place on the shown part of the account, in the order itemPlaces
 * describes.
 * @param {Snapshot} snapshot
 * @param {Settings} settings
 * @param {PlaceVisitor} visit
 */
function eachPlace(snapshot, settings, visit) {
  for (const character of snapshot.characters) {
    if (character.hidden && !settings.showHidden) continue;
    visit(character.name, "bags", "Bags", slotsOf(character.bags));
    visit(character.name, "bank", "Bank", slotsOf(character.bank ?? []));
    visit(character.name, "equipped", "Equipped", Object.values(character.equipped));
    visit(character.name, "mail", "Mail", character.mail);
  }
  for (const guild of snapshot.guilds) {
    for (const tab of guild.tabs) {
      visit(guild.name, "guild", `Guild bank: ${tab.name ?? `Tab ${tab.index}`}`, tab.slots);
    }
  }
}

/**
 * @param {Container[]} containers
 * @returns {(Item | null)[]}
 */
function slotsOf(containers) {
  return containers.flatMap((container) => container.slots);
}

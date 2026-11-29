// Turns the part of the address after `#` into the page to show (spec §9.3). Hash addresses work
// on GitHub Pages without any server setup. An address the site doesn't know, for example an old
// bookmark, opens the Overview, so there is never a blank page.

import { EMPTY_SEARCH, PLACE_KINDS } from "./search.js";

/** @typedef {import("./types.js").Snapshot} Snapshot */
/** @typedef {import("./settings.js").Settings} Settings */
/** @typedef {import("./search.js").SearchRequest} SearchRequest */

/** @typedef {"gold" | "name"} Sort */

/** @typedef {"bags" | "bank" | "equipped" | "mail"} CharacterTab */

/**
 * @typedef {{ page: "overview", sort: Sort } | { page: "import" } | { page: "settings" }
 *   | { page: "character", id: string, tab: CharacterTab } | { page: "search", search: SearchRequest }}
 *   Route
 */

/** @typedef {Route["page"]} Page */

/** The tabs of a character's page, in the order they are shown. */
/** @type {readonly CharacterTab[]} */
export const CHARACTER_TABS = ["bags", "bank", "equipped", "mail"];

/** @type {Readonly<Record<CharacterTab, string>>} */
export const CHARACTER_TAB_LABELS = {
  bags: "Bags",
  bank: "Bank",
  equipped: "Equipped",
  mail: "Mail",
};

/** @type {Readonly<Record<Exclude<Page, "character">, string>>} */
const PAGE_TITLES = {
  overview: "Overview",
  import: "Import",
  settings: "Settings",
  search: "Search",
};

/**
 * @param {string} hash `location.hash`, e.g. "#/?sort=name" or "" when there is none
 * @returns {Route}
 */
export function parseRoute(hash) {
  const address = hash.startsWith("#") ? hash.slice(1) : hash;
  const queryStart = address.indexOf("?");
  const path = queryStart === -1 ? address : address.slice(0, queryStart);
  const query = new URLSearchParams(queryStart === -1 ? "" : address.slice(queryStart + 1));
  /** @type {Route} */
  const overview = { page: "overview", sort: query.get("sort") === "name" ? "name" : "gold" };

  if (path === "/import") return { page: "import" };
  if (path === "/settings") return { page: "settings" };
  if (path === "/search") return { page: "search", search: parseSearch(query) };

  // The path is split before decoding, so a "/" inside a character ID (written as %2F) stays
  // part of the ID.
  const [, section, encodedId, encodedTab] = path.split("/");
  if (section === "char" && encodedId) {
    const id = decode(encodedId);
    if (id === null) return overview;
    const tab = CHARACTER_TABS.find((known) => known === decode(encodedTab ?? "")) ?? "bags";
    return { page: "character", id, tab };
  }
  return overview;
}

/**
 * @param {string} id a character ID, e.g. "Alpha Test-Realm"
 * @param {CharacterTab} tab
 * @returns {string} e.g. "#/char/Alpha%20Test-Realm/bags"
 */
export function characterHref(id, tab) {
  return `#/char/${encodeURIComponent(id)}/${tab}`;
}

/**
 * The address of a search (spec §9.3), e.g. "#/search?q=linen&in=bags,mail&quality=2&sort=total".
 * Values that are the default are left out, so the empty search is "#/search".
 * @param {SearchRequest} request
 * @returns {string}
 */
export function searchHref(request) {
  const params = new URLSearchParams();
  if (request.query !== "") params.set("q", request.query);
  if (request.kinds.length > 0) params.set("in", request.kinds.join(","));
  if (request.qualities.length > 0) params.set("quality", request.qualities.join(","));
  if (request.sort !== EMPTY_SEARCH.sort) params.set("sort", request.sort);
  // URLSearchParams writes the lists' commas as %2C. Commas are allowed as they are, and easier
  // to read in the address bar. A "%2C" typed into the box is written as %252C, so it stays.
  const text = params.toString().replaceAll("%2C", ",");
  return text === "" ? "#/search" : `#/search?${text}`;
}

/**
 * Decides which page shows for a route. With no data, only Import and Settings have something to
 * show, so the Overview, character and search pages show the Import screen (spec §5.1). A character that
 * isn't in the snapshot, or is hidden while hidden characters aren't shown, opens the Overview.
 * @param {Route} route
 * @param {Snapshot | null} snapshot
 * @param {Settings} settings
 * @returns {Page}
 */
export function pageToShow(route, snapshot, settings) {
  if (route.page === "import" || route.page === "settings") return route.page;
  if (snapshot === null) return "import";
  if (route.page === "search") return "search";
  if (route.page === "character") {
    const shown = snapshot.characters.some((character) =>
      character.id === route.id && (settings.showHidden || !character.hidden)
    );
    return shown ? "character" : "overview";
  }
  return "overview";
}

/**
 * The name of the page that shows, for the browser tab and for screen readers, e.g. "Overview" or
 * "Alpha Test · Bank" for a character.
 * @param {Page} page what pageToShow picked for the route
 * @param {Route} route
 * @param {Snapshot | null} snapshot
 * @returns {string}
 */
export function pageTitle(page, route, snapshot) {
  if (page !== "character") return PAGE_TITLES[page];
  if (route.page !== "character") return PAGE_TITLES.overview;
  const label = CHARACTER_TAB_LABELS[route.tab];
  const name = snapshot?.characters.find((character) => character.id === route.id)?.name;
  return name === undefined ? label : `${name} · ${label}`;
}

/**
 * Reads a search from the address. What the site doesn't know is dropped without an error: other
 * place kinds, qualities that aren't 0–7 written plainly ("2", not "02" or "2.5"), and other
 * sorts. Both lists come out without repeats, kinds in chip order and qualities lowest first.
 * The query is kept as typed, spaces included.
 * @param {URLSearchParams} query
 * @returns {SearchRequest}
 */
function parseSearch(query) {
  /** @param {string} name */
  const list = (name) => (query.get(name) ?? "").split(",");
  const qualities = new Set(list("quality").filter((text) => /^[0-7]$/.test(text)).map(Number));
  return {
    query: query.get("q") ?? "",
    kinds: PLACE_KINDS.filter((kind) => list("in").includes(kind)),
    qualities: [...qualities].sort((a, b) => a - b),
    sort: query.get("sort") === "total" ? "total" : "name",
  };
}

/**
 * @param {string} text
 * @returns {string | null} null when the text isn't valid percent-encoding
 */
function decode(text) {
  try {
    return decodeURIComponent(text);
  } catch {
    return null;
  }
}

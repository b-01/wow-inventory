// Turns the part of the address after `#` into the page to show (spec §9.3). Hash addresses work
// on GitHub Pages without any server setup. An address the site doesn't know, for example an old
// bookmark, opens the Overview, so there is never a blank page.

/** @typedef {import("./types.js").Snapshot} Snapshot */
/** @typedef {import("./settings.js").Settings} Settings */

/** @typedef {"gold" | "name"} Sort */

/** @typedef {"bags" | "bank" | "equipped" | "mail"} CharacterTab */

/**
 * @typedef {{ page: "overview", sort: Sort } | { page: "import" } | { page: "settings" }
 *   | { page: "character", id: string, tab: CharacterTab }} Route
 */

/** @typedef {Route["page"]} Page */

/** @type {readonly CharacterTab[]} */
const CHARACTER_TABS = ["bags", "bank", "equipped", "mail"];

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
 * Decides which page shows for a route. With no data, only Import and Settings have something to
 * show, so the Overview and character pages show the Import screen (spec §5.1). A character that
 * isn't in the snapshot, or is hidden while hidden characters aren't shown, opens the Overview.
 * @param {Route} route
 * @param {Snapshot | null} snapshot
 * @param {Settings} settings
 * @returns {Page}
 */
export function pageToShow(route, snapshot, settings) {
  if (route.page === "import" || route.page === "settings") return route.page;
  if (snapshot === null) return "import";
  if (route.page === "character") {
    const shown = snapshot.characters.some((character) =>
      character.id === route.id && (settings.showHidden || !character.hidden)
    );
    return shown ? "character" : "overview";
  }
  return "overview";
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

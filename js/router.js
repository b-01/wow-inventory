// Turns the part of the address after `#` into the page to show (spec §9.3). Hash addresses work
// on GitHub Pages without any server setup. An address the site doesn't know, for example an old
// bookmark, opens the Overview, so there is never a blank page.

/** @typedef {"gold" | "name"} Sort */

/** @typedef {{ page: "overview", sort: Sort } | { page: "import" } | { page: "settings" }} Route */

/**
 * @param {string} hash `location.hash`, e.g. "#/?sort=name" or "" when there is none
 * @returns {Route}
 */
export function parseRoute(hash) {
  const address = hash.startsWith("#") ? hash.slice(1) : hash;
  const queryStart = address.indexOf("?");
  const path = queryStart === -1 ? address : address.slice(0, queryStart);
  const query = new URLSearchParams(queryStart === -1 ? "" : address.slice(queryStart + 1));

  if (path === "/import") return { page: "import" };
  if (path === "/settings") return { page: "settings" };
  return { page: "overview", sort: query.get("sort") === "name" ? "name" : "gold" };
}

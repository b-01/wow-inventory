import { assertEquals } from "@std/assert";
import { characterHref, pageToShow, parseRoute } from "../../js/router.js";
import { DEFAULT_SETTINGS } from "../../js/settings.js";

/** @typedef {import("../../js/router.js").Route} Route */
/** @typedef {import("../../js/router.js").Page} Page */
/** @typedef {import("../../js/types.js").Snapshot} Snapshot */
/** @typedef {import("../../js/types.js").Character} Character */

Deno.test("parseRoute reads every address", () => {
  /** @type {Route} */
  const byGold = { page: "overview", sort: "gold" };
  /** @type {[string, Route][]} */
  const cases = [
    ["", byGold],
    ["#", byGold],
    ["#/", byGold],
    ["#/?sort=name", { page: "overview", sort: "name" }],
    ["#/?sort=gold", byGold],
    ["#/?sort=size", byGold],
    ["#/import", { page: "import" }],
    ["#/settings", { page: "settings" }],
    ["#/char/Alpha%20Test-R/bank", { page: "character", id: "Alpha Test-R", tab: "bank" }],
    ["#/char/A-R/mail", { page: "character", id: "A-R", tab: "mail" }],
    ["#/char/A-R", { page: "character", id: "A-R", tab: "bags" }],
    ["#/char/A-R/equipped", { page: "character", id: "A-R", tab: "equipped" }],
    ["#/char/A-R/inventory", { page: "character", id: "A-R", tab: "bags" }],
    ["#/char/%E0%A4%A/bags", byGold],
    ["#/char/", byGold],
    ["#/char", byGold],
    ["#/guild/G-R/3", byGold],
    ["#/nonsense", byGold],
    ["#import", byGold],
  ];
  for (const [hash, route] of cases) {
    assertEquals(parseRoute(hash), route, hash);
  }
});

Deno.test("characterHref and parseRoute agree on odd IDs", () => {
  for (const id of ["A/B?#%-R", "Alpha Test-R"]) {
    assertEquals(parseRoute(characterHref(id, "mail")), { page: "character", id, tab: "mail" });
    assertEquals(parseRoute(characterHref(id, "equipped")), {
      page: "character",
      id,
      tab: "equipped",
    });
  }
  assertEquals(characterHref("Alpha Test-R", "bags"), "#/char/Alpha%20Test-R/bags");
});

/**
 * @param {string} id
 * @param {boolean} hidden
 * @returns {Character}
 */
function character(id, hidden) {
  return { id, name: id, realm: "R", hidden, money: 0, bags: [], equipped: {}, mail: [] };
}

/** @type {Snapshot} */
const SNAPSHOT = {
  format: "fiv-snapshot",
  schemaVersion: 1,
  importedAt: "2026-11-29T10:00:00.000Z",
  characters: [character("A-R", false), character("H-R", true)],
  guilds: [],
};

Deno.test("pageToShow picks the page", () => {
  const showHidden = { ...DEFAULT_SETTINGS, showHidden: true };
  /** @type {[Route, Snapshot | null, typeof DEFAULT_SETTINGS, Page][]} */
  const cases = [
    [{ page: "character", id: "A-R", tab: "bags" }, SNAPSHOT, DEFAULT_SETTINGS, "character"],
    [{ page: "character", id: "A-R", tab: "bags" }, null, DEFAULT_SETTINGS, "import"],
    [{ page: "character", id: "X-R", tab: "bags" }, SNAPSHOT, DEFAULT_SETTINGS, "overview"],
    [{ page: "character", id: "H-R", tab: "bags" }, SNAPSHOT, DEFAULT_SETTINGS, "overview"],
    [{ page: "character", id: "H-R", tab: "bags" }, SNAPSHOT, showHidden, "character"],
    [{ page: "overview", sort: "gold" }, SNAPSHOT, DEFAULT_SETTINGS, "overview"],
    [{ page: "overview", sort: "gold" }, null, DEFAULT_SETTINGS, "import"],
    [{ page: "import" }, SNAPSHOT, DEFAULT_SETTINGS, "import"],
    [{ page: "settings" }, null, DEFAULT_SETTINGS, "settings"],
  ];
  for (const [route, snapshot, settings, page] of cases) {
    assertEquals(pageToShow(route, snapshot, settings), page, JSON.stringify([route, settings]));
  }
});

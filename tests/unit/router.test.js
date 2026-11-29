import { assertEquals } from "@std/assert";
import { characterHref, pageTitle, pageToShow, parseRoute, searchHref } from "../../js/router.js";
import { EMPTY_SEARCH } from "../../js/search.js";
import { DEFAULT_SETTINGS } from "../../js/settings.js";

/** @typedef {import("../../js/router.js").Route} Route */
/** @typedef {import("../../js/router.js").Page} Page */
/** @typedef {import("../../js/types.js").Snapshot} Snapshot */
/** @typedef {import("../../js/types.js").Character} Character */
/** @typedef {import("../../js/search.js").SearchRequest} SearchRequest */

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
    ["#/search", { page: "search", search: EMPTY_SEARCH }],
    ["#/search?q=linen", { page: "search", search: { ...EMPTY_SEARCH, query: "linen" } }],
    ["#/search?q=a+b&in=mail,bags,mail,x&quality=3,1,9,01,2.5,3&sort=total", {
      page: "search",
      search: { query: "a b", kinds: ["bags", "mail"], qualities: [1, 3], sort: "total" },
    }],
    ["#/search?sort=other&in=&quality=", { page: "search", search: EMPTY_SEARCH }],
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

Deno.test("searchHref leaves out defaults", () => {
  assertEquals(searchHref(EMPTY_SEARCH), "#/search");
  assertEquals(searchHref({ ...EMPTY_SEARCH, query: "linen" }), "#/search?q=linen");
});

Deno.test("searchHref and parseRoute agree", () => {
  for (const query of ["a&b=c#d%", "  linen  ", "日本", "+", "id:2589"]) {
    /** @type {SearchRequest} */
    const search = { query, kinds: ["bank", "guild"], qualities: [0, 7], sort: "total" };
    assertEquals(parseRoute(searchHref(search)), { page: "search", search }, query);
  }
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
    [{ page: "search", search: EMPTY_SEARCH }, SNAPSHOT, DEFAULT_SETTINGS, "search"],
    [{ page: "search", search: EMPTY_SEARCH }, null, DEFAULT_SETTINGS, "import"],
  ];
  for (const [route, snapshot, settings, page] of cases) {
    assertEquals(pageToShow(route, snapshot, settings), page, JSON.stringify([route, settings]));
  }
});

Deno.test("pageTitle names each page", () => {
  const named = { ...SNAPSHOT, characters: [{ ...character("A-R", false), name: "A" }] };
  assertEquals(pageTitle("overview", { page: "overview", sort: "gold" }, named), "Overview");
  assertEquals(pageTitle("import", { page: "import" }, null), "Import");
  assertEquals(pageTitle("settings", { page: "settings" }, null), "Settings");
  assertEquals(pageTitle("search", { page: "search", search: EMPTY_SEARCH }, named), "Search");
  assertEquals(
    pageTitle("character", { page: "character", id: "A-R", tab: "bank" }, named),
    "A · Bank",
  );
});

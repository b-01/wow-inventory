import { assertEquals } from "@std/assert";
import { EMPTY_SEARCH, itemPlaces, searchChips, searchItems } from "../../js/search.js";
import { DEFAULT_SETTINGS } from "../../js/settings.js";

/** @typedef {import("../../js/types.js").Snapshot} Snapshot */
/** @typedef {import("../../js/types.js").Character} Character */
/** @typedef {import("../../js/types.js").Item} Item */

/**
 * @param {number} itemId
 * @param {number} count
 * @returns {Item}
 */
const item = (itemId, count) => ({ itemId, count, name: `Item ${itemId}` });

/**
 * @param {string} name
 * @param {Partial<Character>} [extra]
 * @returns {Character}
 */
function character(name, extra = {}) {
  return {
    id: `${name}-R`,
    name,
    realm: "R",
    hidden: false,
    money: 0,
    bags: [],
    equipped: {},
    mail: [],
    ...extra,
  };
}

/** @type {Snapshot} */
const SNAPSHOT = {
  format: "fiv-snapshot",
  schemaVersion: 1,
  importedAt: "2026-11-29T10:00:00.000Z",
  characters: [
    character("A", {
      bags: [
        { id: 0, label: "Backpack", slots: [item(7, 2), null, item(8, 9)] },
        { id: 1, label: "Bag 1", slots: [item(7, 3)] },
      ],
      bank: [{ id: 1, label: "Tab 1", slots: [item(7, 1), item(8, 1)] }],
      equipped: { 1: item(7, 1), 2: item(8, 1) },
      mail: [item(8, 2), item(7, 4)],
    }),
    character("B", { hidden: true, bags: [{ id: 0, label: "Backpack", slots: [item(7, 7)] }] }),
    character("C", { mail: [item(8, 1)] }),
  ],
  guilds: [{
    id: "G-R",
    name: "G",
    realm: "R",
    money: 0,
    tabs: [
      { index: 1, name: "Mats", slots: [item(7, 5), null] },
      { index: 2, slots: [item(7, 6), item(8, 1)] },
    ],
  }],
};

Deno.test("itemPlaces sums each owner and place", () => {
  assertEquals(itemPlaces(SNAPSHOT, DEFAULT_SETTINGS, 7), {
    total: 22,
    places: [
      { owner: "A", kind: "bags", place: "Bags", count: 5 },
      { owner: "A", kind: "bank", place: "Bank", count: 1 },
      { owner: "A", kind: "equipped", place: "Equipped", count: 1 },
      { owner: "A", kind: "mail", place: "Mail", count: 4 },
      { owner: "G", kind: "guild", place: "Guild bank: Mats", count: 5 },
      { owner: "G", kind: "guild", place: "Guild bank: Tab 2", count: 6 },
    ],
  });
});

Deno.test("itemPlaces leaves out hidden characters unless the setting is on", () => {
  const shown = itemPlaces(SNAPSHOT, { ...DEFAULT_SETTINGS, showHidden: true }, 7);
  assertEquals(shown.total, 29);
  assertEquals(shown.places[4], { owner: "B", kind: "bags", place: "Bags", count: 7 });
  assertEquals(shown.places.length, 7);
});

Deno.test("itemPlaces gives nothing for an item nobody has", () => {
  assertEquals(itemPlaces(SNAPSHOT, DEFAULT_SETTINGS, 99), { total: 0, places: [] });
});

/**
 * @param {number} itemId
 * @param {number} count
 * @param {string} name
 * @param {number} [quality]
 * @returns {Item}
 */
const named = (itemId, count, name, quality) =>
  quality === undefined ? { itemId, count, name } : { itemId, count, name, quality };

/**
 * @param {Character[]} characters
 * @returns {Snapshot}
 */
const snapshotOf = (characters) => ({ ...SNAPSHOT, characters, guilds: [] });

const SWORDS = snapshotOf([
  character("S", {
    bags: [{
      id: 0,
      label: "Backpack",
      slots: [
        named(1, 9, "Rare Sword", 3),
        named(2, 5, "Plain Sword", 1),
        named(3, 5, "Odd Sword"),
      ],
    }],
  }),
]);

/**
 * @param {Snapshot} snapshot
 * @param {Partial<import("../../js/search.js").SearchRequest>} request
 * @param {typeof DEFAULT_SETTINGS} [settings]
 */
const search = (snapshot, request, settings = DEFAULT_SETTINGS) =>
  searchItems(snapshot, settings, { ...EMPTY_SEARCH, ...request });

/** @param {import("../../js/search.js").SearchResult[]} results */
const ids = (results) => results.map((result) => result.item.itemId);
/** @param {import("../../js/search.js").SearchResult[]} results */
const totals = (results) => results.map((result) => result.total);
/** @param {import("../../js/search.js").SearchResult[]} results */
const names = (results) => results.map((result) => result.item.name);

Deno.test("searchItems groups by item and sums the account", () => {
  const results = search(SNAPSHOT, { query: "item" });
  assertEquals(ids(results), [7, 8]);
  assertEquals(totals(results), [22, 15]);
  assertEquals(results[0].places, itemPlaces(SNAPSHOT, DEFAULT_SETTINGS, 7).places);
});

Deno.test("searchItems matches names without case, and id:", () => {
  /** @type {[string, number[]][]} */
  const cases = [
    ["ITEM 8", [8]],
    ["id:7", [7]],
    [" ID: 8 ", [8]],
    ["id:99", []],
    ["", []],
    ["   ", []],
    ["item 9", []],
    ["(", []],
  ];
  for (const [query, expected] of cases) {
    assertEquals(ids(search(SNAPSHOT, { query })), expected, query);
  }
});

Deno.test("searchItems leaves out hidden characters unless the setting is on", () => {
  assertEquals(totals(search(SNAPSHOT, { query: "item 7", kinds: ["bags"] })), [5]);
  const showHidden = { ...DEFAULT_SETTINGS, showHidden: true };
  assertEquals(totals(search(SNAPSHOT, { query: "item 7", kinds: ["bags"] }, showHidden)), [12]);
});

Deno.test("searchItems filters by place and quality", () => {
  const guild = search(SNAPSHOT, { query: "item", kinds: ["guild"] });
  assertEquals(totals(guild), [11, 1]);
  assertEquals(guild[0].places, [
    { owner: "G", kind: "guild", place: "Guild bank: Mats", count: 5 },
    { owner: "G", kind: "guild", place: "Guild bank: Tab 2", count: 6 },
  ]);
  assertEquals(totals(search(SNAPSHOT, { query: "item", kinds: ["mail"] })), [4, 3]);

  assertEquals(names(search(SWORDS, { query: "sword", qualities: [3] })), ["Rare Sword"]);
  assertEquals(names(search(SWORDS, { query: "sword", qualities: [1, 3] })), [
    "Plain Sword",
    "Rare Sword",
  ]);
  assertEquals(names(search(SWORDS, { query: "sword", qualities: [] })), [
    "Odd Sword",
    "Plain Sword",
    "Rare Sword",
  ]);
  assertEquals(search(SWORDS, { query: "sword", kinds: ["equipped"] }), []);
});

Deno.test("searchItems sorts by name or by total", () => {
  assertEquals(names(search(SWORDS, { query: "sword", sort: "name" })), [
    "Odd Sword",
    "Plain Sword",
    "Rare Sword",
  ]);
  assertEquals(names(search(SWORDS, { query: "sword", sort: "total" })), [
    "Rare Sword",
    "Odd Sword",
    "Plain Sword",
  ]);
});

Deno.test("searchItems shows the name that matched", () => {
  const twins = snapshotOf([
    character("T", {
      bags: [{ id: 0, label: "Backpack", slots: [named(5, 1, "Bands of the Bear")] }],
      mail: [named(5, 1, "Bands of the Eagle")],
    }),
  ]);
  const eagle = search(twins, { query: "eagle" });
  assertEquals(names(eagle), ["Bands of the Eagle"]);
  assertEquals(totals(eagle), [2]);
  assertEquals(names(search(twins, { query: "bands" })), ["Bands of the Bear"]);
});

Deno.test("searchChips lists what the account has", () => {
  assertEquals(searchChips(SNAPSHOT, DEFAULT_SETTINGS), {
    kinds: ["bags", "bank", "equipped", "mail", "guild"],
    qualities: [],
  });
  assertEquals(searchChips(SWORDS, DEFAULT_SETTINGS), { kinds: ["bags"], qualities: [1, 3] });

  const hiddenOnly = snapshotOf([
    character("H", {
      hidden: true,
      mail: [named(1, 1, "Hidden Ring", 4)],
    }),
  ]);
  const oddQuality = snapshotOf([character("Q", { mail: [named(1, 1, "Odd Ring", 9)] })]);
  assertEquals(searchChips(oddQuality, DEFAULT_SETTINGS), { kinds: ["mail"], qualities: [] });

  assertEquals(searchChips(hiddenOnly, DEFAULT_SETTINGS), { kinds: [], qualities: [] });
  assertEquals(searchChips(hiddenOnly, { ...DEFAULT_SETTINGS, showHidden: true }), {
    kinds: ["mail"],
    qualities: [4],
  });
});

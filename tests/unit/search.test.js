import { assertEquals } from "@std/assert";
import { itemPlaces } from "../../js/search.js";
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
      { owner: "A", place: "Bags", count: 5 },
      { owner: "A", place: "Bank", count: 1 },
      { owner: "A", place: "Equipped", count: 1 },
      { owner: "A", place: "Mail", count: 4 },
      { owner: "G", place: "Guild bank: Mats", count: 5 },
      { owner: "G", place: "Guild bank: Tab 2", count: 6 },
    ],
  });
});

Deno.test("itemPlaces leaves out hidden characters unless the setting is on", () => {
  const shown = itemPlaces(SNAPSHOT, { ...DEFAULT_SETTINGS, showHidden: true }, 7);
  assertEquals(shown.total, 29);
  assertEquals(shown.places[4], { owner: "B", place: "Bags", count: 7 });
  assertEquals(shown.places.length, 7);
});

Deno.test("itemPlaces gives nothing for an item nobody has", () => {
  assertEquals(itemPlaces(SNAPSHOT, DEFAULT_SETTINGS, 99), { total: 0, places: [] });
});

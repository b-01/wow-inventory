import { assertEquals, assertStrictEquals } from "@std/assert";
import { overviewModel } from "../../js/views/overview.js";
import { DEFAULT_SETTINGS } from "../../js/settings.js";

/** @typedef {import("../../js/types.js").Snapshot} Snapshot */
/** @typedef {import("../../js/types.js").Character} Character */
/** @typedef {import("../../js/types.js").Guild} Guild */
/** @typedef {import("../../js/types.js").Item} Item */

/** @type {Item} */
const ITEM = { itemId: 2589, count: 1, name: "Linen Cloth" };

/**
 * A character with every required field filled.
 * @param {string} name
 * @param {number} money
 * @param {Partial<Character>} [extra]
 * @returns {Character}
 */
function character(name, money, extra = {}) {
  return {
    id: `${name}-R`,
    name,
    realm: "R",
    hidden: false,
    money,
    bags: [],
    equipped: {},
    mail: [],
    ...extra,
  };
}

/**
 * @param {Character[]} characters
 * @param {Guild[]} [guilds]
 * @returns {Snapshot}
 */
function snapshot(characters, guilds = []) {
  return {
    format: "fiv-snapshot",
    schemaVersion: 1,
    importedAt: "2026-11-29T10:00:00.000Z",
    characters,
    guilds,
  };
}

const ABC = snapshot([character("A", 5), character("C", 10), character("B", 10)]);

Deno.test("overviewModel sorts by gold, richest first, then by name", () => {
  const model = overviewModel(ABC, DEFAULT_SETTINGS, "gold");
  assertEquals(model.characters.map((c) => c.name), ["B", "C", "A"]);
});

Deno.test("overviewModel sorts by name", () => {
  const model = overviewModel(ABC, DEFAULT_SETTINGS, "name");
  assertEquals(model.characters.map((c) => c.name), ["A", "B", "C"]);
});

Deno.test("overviewModel leaves out hidden characters unless the setting is on", () => {
  const data = snapshot([character("A", 100), character("B", 200, { hidden: true })]);

  const shown = overviewModel(data, DEFAULT_SETTINGS, "gold");
  assertEquals(shown.characters.map((c) => c.name), ["A"]);
  assertStrictEquals(shown.total, 100);

  const all = overviewModel(data, { ...DEFAULT_SETTINGS, showHidden: true }, "gold");
  assertEquals(all.characters.map((c) => c.name), ["B", "A"]);
  assertStrictEquals(all.total, 300);
  assertStrictEquals(all.characters[0].hidden, true);
});

Deno.test("overviewModel adds guild gold only when the setting is on", () => {
  const data = snapshot([character("A", 100)], [{
    id: "G-R",
    name: "G",
    realm: "R",
    money: 5000,
    tabs: [],
  }]);

  const without = overviewModel(data, DEFAULT_SETTINGS, "gold");
  assertStrictEquals(without.total, 100);
  assertStrictEquals(without.includesGuildGold, false);
  assertEquals(without.guilds, [{ id: "G-R", name: "G", money: 5000 }]);

  const with_ = overviewModel(data, { ...DEFAULT_SETTINGS, includeGuildGold: true }, "gold");
  assertStrictEquals(with_.total, 5100);
  assertStrictEquals(with_.includesGuildGold, true);
});

Deno.test("overviewModel counts used and total slots", () => {
  const bags = [
    { id: 0, label: "Backpack", slots: [ITEM, null] },
    { id: 1, label: "Bag 1", slots: [null, null, ITEM] },
  ];
  const noBank = overviewModel(snapshot([character("A", 0, { bags })]), DEFAULT_SETTINGS, "gold");
  assertEquals(noBank.characters[0].bags, { used: 2, total: 5 });
  assertStrictEquals(noBank.characters[0].bank, null);

  const bank = [{ id: 1, label: "Tab 1", slots: [ITEM, null] }];
  const withBank = overviewModel(
    snapshot([character("A", 0, { bank })]),
    DEFAULT_SETTINGS,
    "gold",
  );
  assertEquals(withBank.characters[0].bank, { used: 1, total: 2 });
});

Deno.test("the keyring is not bag space", () => {
  const bags = [
    { id: 0, label: "Backpack", slots: [ITEM, null] },
    { id: -2, label: "Keyring", slots: [ITEM, ITEM, null, null] },
  ];
  const model = overviewModel(snapshot([character("A", 0, { bags })]), DEFAULT_SETTINGS, "gold");
  assertEquals(model.characters[0].bags, { used: 1, total: 2 });
});

Deno.test("overviewModel joins class and race, leaving out missing parts", () => {
  /** @param {Partial<Character>} extra */
  const description = (extra) =>
    overviewModel(snapshot([character("A", 0, extra)]), DEFAULT_SETTINGS, "gold")
      .characters[0].description;
  assertStrictEquals(description({ className: "Mage", race: "Night Elf" }), "Mage · Night Elf");
  assertStrictEquals(description({ race: "Human" }), "Human");
  assertStrictEquals(description({}), "");
});

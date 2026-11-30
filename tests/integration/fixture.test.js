// Runs the anonymised copy of b01's real Syndicator.lua through the whole import and checks the
// result against values read off the real file by hand.

import { assert, assertEquals, assertStrictEquals } from "@std/assert";
import { parseLua } from "../../js/lua-parser.js";
import { normalise, parseItemVariant } from "../../js/syndicator.js";
import { formatMoney } from "../../js/money.js";
import { summarise, validateSnapshot } from "../../js/snapshot.js";
import { importText } from "../../js/import-export.js";
import { overviewModel } from "../../js/views/overview.js";
import { DEFAULT_SETTINGS } from "../../js/settings.js";
import { EMPTY_SEARCH, itemPlaces, searchChips, searchItems } from "../../js/search.js";
import { paperDollModel } from "../../js/views/paperdoll.js";
import { itemDataUrl, itemStatsUrl } from "../../js/wowhead.js";

/** @typedef {import("../../js/types.js").Character} Character */
/** @typedef {import("../../js/types.js").Container} Container */

const fixture = await Deno.readTextFile(new URL("../fixtures/sample-anon.lua", import.meta.url));
const { snapshot, unknownKeys } = normalise(parseLua(fixture), {
  importedAt: "2026-11-29T00:00:00.000Z",
});

/**
 * @param {string} name
 * @returns {Character}
 */
function character(name) {
  const found = snapshot.characters.find((c) => c.name === name);
  if (!found) throw new Error(`no character named ${name}`);
  return found;
}

/** @param {Container[]} containers */
const labels = (containers) => containers.map((c) => c.label);
/** @param {Container[]} containers */
const sizes = (containers) => containers.map((c) => c.slots.length);
/** @param {Container[]} containers */
const used = (containers) => containers.map((c) => c.slots.filter((slot) => slot !== null).length);
/** @param {Character} c */
const equippedSlots = (c) => Object.keys(c.equipped).map(Number);

Deno.test("fixture: characters, realm, version and no unknown keys", () => {
  assertEquals(snapshot.characters.map((c) => c.name), [
    "Alpha Test",
    "Bravo Test",
    "Charlie Test",
    "Delta Test",
  ]);
  assertEquals(snapshot.characters.map((c) => c.realm), [
    "Testrealm",
    "Testrealm",
    "Testrealm",
    "Testrealm",
  ]);
  assertStrictEquals(snapshot.syndicatorVersion, 2);
  assertEquals(unknownKeys, { data: [], characters: {}, guilds: {} });
});

Deno.test("fixture: Alpha's details", () => {
  const alpha = character("Alpha Test");
  assertEquals(alpha.classToken, "DRUID");
  assertEquals(alpha.race, "Night Elf");
  assertEquals(alpha.faction, "Alliance");
  assertEquals(alpha.guildId, "Guild One-Testrealm");
  assertEquals(alpha.money, 975829);
});

Deno.test("fixture: Alpha's bags", () => {
  const { bags } = character("Alpha Test");
  assertEquals(labels(bags), [
    "Backpack",
    "Bag 1",
    "Bag 2",
    "Bag 3",
    "Bag 4",
    "Reagent Bag",
    "Keyring",
  ]);
  assertEquals(sizes(bags), [20, 12, 10, 10, 10, 8, 4]);
  assertEquals(used(bags), [20, 12, 2, 0, 1, 7, 2]);

  const backpack = bags[0].slots;
  assertEquals(backpack[0]?.itemId, 6948);
  assertEquals(backpack[0]?.name, "Hearthstone");
  assertEquals(backpack[0]?.count, 1);
  assertEquals(backpack[4]?.itemId, 17034);
  assertEquals(backpack[4]?.name, "Maple Seed");
  assertEquals(backpack[4]?.count, 4);

  const keyring = bags[6].slots;
  assertEquals(keyring[0]?.itemId, 277507);
  assertEquals(keyring[0]?.name, "Dalaran Sewer Key");
  assertEquals(keyring[1]?.itemId, 7146);
  assertEquals(keyring[1]?.name, "The Scarlet Key");
});

Deno.test("fixture: Alpha's bank, equipped and mail", () => {
  const alpha = character("Alpha Test");
  const bank = alpha.bank ?? [];
  assertEquals(bank.map(({ id, label }) => ({ id, label })), [
    { id: 1, label: "Tab 1" },
    { id: 2, label: "Tab 2" },
  ]);
  assertEquals(sizes(bank), [48, 10]);
  assertEquals(used(bank), [48, 7]);

  assertEquals(equippedSlots(alpha), [1, 2, 3, 5, 6, 7, 8, 9, 10, 11, 12, 13, 15, 16, 18]);
  assertEquals(alpha.equipped[1].itemId, 252455);
  assertEquals(alpha.equipped[18].itemId, 263411);

  assertEquals(alpha.mail.length, 2);
  const leather = alpha.mail[1];
  assertEquals(leather.itemId, 4234);
  assertEquals(leather.name, "Heavy Leather");
  assertEquals(leather.count, 8);
  assertEquals(leather.expiresAt, "2026-12-28T23:37:41.000Z");
});

Deno.test("fixture: Bravo", () => {
  const bravo = character("Bravo Test");
  assertEquals(bravo.classToken, "PRIEST");
  assertEquals(bravo.money, 20450);
  assertEquals(labels(bravo.bags), ["Backpack", "Bag 1", "Bag 2", "Bag 3", "Bag 4", "Keyring"]);
  assertEquals(sizes(bravo.bags), [20, 10, 10, 10, 10, 4]);
  const bank = bravo.bank ?? [];
  assertEquals(sizes(bank), [48]);
  assertEquals(used(bank), [19]);
  assertEquals(bravo.mail.length, 3);
  assertEquals(bravo.mail[2].name, "Smoked Sagefish");
  assertEquals(bravo.mail[2].count, 17);
});

Deno.test("fixture: Charlie", () => {
  const charlie = character("Charlie Test");
  assertEquals(charlie.classToken, "ROGUE");
  assertEquals(charlie.money, 32501);
  assertEquals(labels(charlie.bags), ["Backpack", "Keyring"]);
  assertEquals(used(charlie.bags), [0, 0]);
  const bank = charlie.bank ?? [];
  assertEquals(sizes(bank), [48]);
  assertEquals(used(bank), [9]);
  assertEquals(equippedSlots(charlie), [4, 7, 8, 16, 18]);
});

Deno.test("fixture: Delta", () => {
  const delta = character("Delta Test");
  assertEquals(delta.classToken, "PALADIN");
  assertEquals(delta.money, 5252);
  assertEquals(labels(delta.bags), ["Backpack", "Bag 1", "Bag 2", "Keyring"]);
  assertEquals(sizes(delta.bags), [20, 8, 4, 4]);
  assertEquals(used(delta.bags), [6, 0, 2, 0]);
  assertStrictEquals(delta.bank, undefined);
  assertEquals(equippedSlots(delta), [4, 5, 6, 7, 8, 9, 10, 15, 16]);
});

Deno.test("fixture: guilds", () => {
  assertEquals(snapshot.guilds, [
    {
      id: "Guild One-Testrealm",
      name: "Guild One",
      realm: "Testrealm",
      faction: "Alliance",
      money: 0,
      tabs: [],
    },
  ]);
});

Deno.test("fixture: account gold total", () => {
  const total = snapshot.characters.reduce((sum, c) => sum + c.money, 0);
  assertStrictEquals(total, 1034032);
  assertStrictEquals(formatMoney(total), "103g 40s 32c");
});

Deno.test("fixture: overview", () => {
  const model = overviewModel(snapshot, DEFAULT_SETTINGS, "gold");
  assertEquals(model.characters.map((c) => c.name), [
    "Alpha Test",
    "Charlie Test",
    "Bravo Test",
    "Delta Test",
  ]);
  assertStrictEquals(model.total, 1034032);
  const [alpha, , , delta] = model.characters;
  assertEquals(alpha.bags, { used: 42, total: 70 });
  assertEquals(alpha.bank, { used: 55, total: 58 });
  assertStrictEquals(delta.bank, null);
});

Deno.test("fixture: where Heavy Leather is", () => {
  assertEquals(itemPlaces(snapshot, DEFAULT_SETTINGS, 4234), {
    total: 55,
    places: [
      { owner: "Alpha Test", kind: "mail", place: "Mail", count: 8 },
      { owner: "Bravo Test", kind: "bags", place: "Bags", count: 47 },
    ],
  });
});

Deno.test("fixture: searching linen", () => {
  const results = searchItems(snapshot, DEFAULT_SETTINGS, { ...EMPTY_SEARCH, query: "linen" });
  assertEquals(results.map((result) => [result.item.name, result.total]), [
    ["Heavy Linen Gloves", 1],
    ["Linen Cloth", 51],
    ["Red Linen Bag", 2],
  ]);
  assertEquals(results[1].places, [
    { owner: "Bravo Test", kind: "bags", place: "Bags", count: 37 },
    { owner: "Delta Test", kind: "bags", place: "Bags", count: 14 },
  ]);
});

Deno.test("fixture: search chips", () => {
  assertEquals(searchChips(snapshot, DEFAULT_SETTINGS), {
    kinds: ["bags", "bank", "equipped", "mail"],
    qualities: [0, 1, 2, 3],
  });
});

Deno.test("fixture: searching a big account stays quick", () => {
  const characters = Array.from(
    { length: 120 },
    (_, copy) => snapshot.characters.map((c) => ({ ...c, id: `${c.id}-${copy}` })),
  ).flat();
  const big = { ...snapshot, characters };
  const start = performance.now();
  const results = searchItems(big, DEFAULT_SETTINGS, { ...EMPTY_SEARCH, query: "e" });
  const elapsed = performance.now() - start;
  assert(results.length > 0);
  assert(elapsed < 150, `took ${Math.round(elapsed)} ms`);
});

Deno.test("fixture: every crafter ID is the fake one", () => {
  const ids = fixture.match(/Player-[^:|"]*/g) ?? [];
  assert(ids.length > 0);
  assertEquals(new Set(ids), new Set(["Player-0000-00000000"]));
});

Deno.test("fixture: about 10 MB parses in under 3 seconds (spec §6.1)", () => {
  const big = fixture.repeat(Math.ceil(10_000_000 / fixture.length));
  const start = performance.now();
  parseLua(big);
  const elapsed = performance.now() - start;
  assert(elapsed < 3000, `took ${Math.round(elapsed)} ms`);
});

Deno.test("fixture: the snapshot is valid", () => {
  assertStrictEquals(validateSnapshot(snapshot), snapshot);
});

Deno.test("fixture: summary", () => {
  assertEquals(summarise(snapshot), "4 characters · 1 guild · 210 item stacks · 103g 40s 32c");
});

Deno.test("fixture: export then import gives the same snapshot", () => {
  const { snapshot: imported } = importText(JSON.stringify(snapshot), {
    importedAt: "2030-01-01T00:00:00.000Z",
  });
  assertEquals(imported, snapshot);
});

Deno.test("fixture: Alpha's paper doll", () => {
  const doll = paperDollModel(character("Alpha Test").equipped);
  assertEquals(doll.left[0].item?.name, "Defender's Leather Helm");
  assertEquals(doll.right[0].item?.name, "Razzeric's Racing Grips");
  assertEquals(doll.bottom[0].item?.name, "Mograine's Might");
  assertEquals(doll.bottom[2].item?.name, "Idol of Shifting Tides");
  const empty = [...doll.left, ...doll.right, ...doll.bottom].filter((s) => s.item === null);
  assertEquals(empty.map((s) => s.name), ["Shirt", "Tabard", "Trinket 2", "Off Hand"]);
});

Deno.test("fixture: Alpha's gear asks Wowhead for its suffix and enchant", () => {
  const alpha = character("Alpha Test");
  /** @param {number} slot */
  const statsUrl = (slot) => {
    const item = alpha.equipped[slot];
    return itemStatsUrl(item.itemId, parseItemVariant(item.link));
  };
  // Defender's Leather Helm, crafted.
  assertEquals(statsUrl(1), itemDataUrl(252455));
  // Barbaric Harness, crafted and enchanted.
  assertEquals(statsUrl(5), `${itemDataUrl(5739)}&ench=8487`);
  // Potent Bands of the Beast.
  assertEquals(statsUrl(9), `${itemDataUrl(15172)}&bonus=12752`);
  // Mograine's Might: a modifier, but no bonus ID.
  assertEquals(statsUrl(16), itemDataUrl(7723));
});

Deno.test("fixture: enchants and bonus IDs across the account", () => {
  const links = new Set(
    snapshot.characters.flatMap((c) =>
      [
        ...c.bags.flatMap((bag) => bag.slots),
        ...(c.bank ?? []).flatMap((tab) => tab.slots),
        ...Object.values(c.equipped),
        ...c.mail,
      ].map((item) => item?.link)
    ),
  );
  const variants = [...links].map(parseItemVariant);
  // Counted in the fixture's links by hand: 10 have an enchant, 4 have one bonus ID, none more.
  assertEquals(variants.filter((v) => v.enchantId !== undefined).length, 10);
  assertEquals(variants.filter((v) => v.bonusIds.length === 1).length, 4);
  assertEquals(variants.filter((v) => v.bonusIds.length > 1).length, 0);
});

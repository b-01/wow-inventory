import { assertEquals, assertStrictEquals, assertThrows } from "@std/assert";
import {
  DAMAGED_SNAPSHOT_MESSAGE,
  OTHER_VERSION_MESSAGE,
  SnapshotError,
  summarise,
  validateSnapshot,
} from "../../js/snapshot.js";

/** @typedef {import("../../js/types.js").Snapshot} Snapshot */
/** @typedef {import("../../js/types.js").Item} Item */

/** @type {Item} */
const ITEM = {
  itemId: 2589,
  count: 20,
  name: "Linen Cloth",
  quality: 1,
  link: "|cnIQ1:|Hitem:2589::|h[Linen Cloth]|h|r",
  iconFileId: 132889,
  bound: false,
};

/** A snapshot that uses every optional field. */
/** @type {Snapshot} */
const VALID = {
  format: "fiv-snapshot",
  schemaVersion: 1,
  importedAt: "2026-11-29T10:00:00.000Z",
  sourceFileModified: "2026-11-28T22:00:00.000Z",
  syndicatorVersion: 2,
  characters: [{
    id: "Alpha-Realm",
    name: "Alpha",
    realm: "Realm",
    classToken: "MAGE",
    className: "Mage",
    race: "Night Elf",
    faction: "Alliance",
    guildId: "Guild-Realm",
    hidden: false,
    money: 12345678,
    bags: [{ id: 0, label: "Backpack", slots: [ITEM, null] }],
    bank: [{ id: 1, label: "Tab 1", slots: [ITEM] }],
    equipped: { 1: ITEM },
    mail: [{ ...ITEM, expiresAt: "2026-12-28T23:37:41.000Z" }],
  }],
  guilds: [{
    id: "Guild-Realm",
    name: "Guild",
    realm: "Realm",
    faction: "Alliance",
    money: 99999,
    tabs: [{ index: 1, name: "Mats", iconFileId: 133784, slots: [ITEM, null] }],
  }],
};

/**
 * A character with only the required fields.
 * @param {string} name
 * @param {number} money
 */
function bareCharacter(name, money) {
  return {
    id: `${name}-R`,
    name,
    realm: "R",
    hidden: false,
    money,
    bags: [],
    equipped: {},
    mail: [],
  };
}

Deno.test("validateSnapshot returns the same object for a valid snapshot", () => {
  assertStrictEquals(validateSnapshot(VALID), VALID);
  const minimal = {
    format: "fiv-snapshot",
    schemaVersion: 1,
    importedAt: "2026-11-29T10:00:00.000Z",
    characters: [bareCharacter("A", 0)],
    guilds: [],
  };
  assertStrictEquals(validateSnapshot(minimal), minimal);
});

/**
 * Each case changes one thing in a copy of VALID and returns the value to check.
 * @type {[string, (s: any) => unknown][]}
 */
const DAMAGED = [
  ["null", () => null],
  ["an array", () => []],
  ["a string", () => "x"],
  ["format other", (s) => ({ ...s, format: "other" })],
  ["no importedAt", (s) => (delete s.importedAt, s)],
  ["sourceFileModified a number", (s) => ({ ...s, sourceFileModified: 5 })],
  ["syndicatorVersion not whole", (s) => ({ ...s, syndicatorVersion: 2.5 })],
  ["characters an object", (s) => ({ ...s, characters: {} })],
  ["negative money", (s) => (s.characters[0].money = -1, s)],
  ["money a string", (s) => (s.characters[0].money = "5", s)],
  ["no hidden", (s) => (delete s.characters[0].hidden, s)],
  ["a bag slot that is a string", (s) => (s.characters[0].bags[0].slots[1] = "x", s)],
  ["item count 0", (s) => (s.characters[0].bags[0].slots[0].count = 0, s)],
  ["item ID not whole", (s) => (s.characters[0].bags[0].slots[0].itemId = 2.5, s)],
  ["item without name", (s) => (delete s.characters[0].bags[0].slots[0].name, s)],
  ["equipped key 20", (s) => (s.characters[0].equipped["20"] = ITEM, s)],
  ["equipped key 0", (s) => (s.characters[0].equipped["0"] = ITEM, s)],
  ["bank an object", (s) => (s.characters[0].bank = {}, s)],
  ["mail holding null", (s) => (s.characters[0].mail = [null], s)],
  ["guild without tabs", (s) => (delete s.guilds[0].tabs, s)],
  ["guild tab index a string", (s) => (s.guilds[0].tabs[0].index = "1", s)],
];

Deno.test("validateSnapshot rejects a damaged snapshot", () => {
  for (const [name, damage] of DAMAGED) {
    const value = damage(structuredClone(VALID));
    assertThrows(() => validateSnapshot(value), SnapshotError, DAMAGED_SNAPSHOT_MESSAGE, name);
  }
});

Deno.test("validateSnapshot says when a snapshot is from another version", () => {
  assertThrows(
    () => validateSnapshot({ ...VALID, schemaVersion: 2 }),
    SnapshotError,
    OTHER_VERSION_MESSAGE,
  );
});

Deno.test("summarise counts every item stack and only character gold", () => {
  assertEquals(summarise(VALID), "1 character · 1 guild · 5 item stacks · 1,234g 56s 78c");
});

Deno.test("summarise uses plurals", () => {
  /** @type {Snapshot} */
  const snapshot = {
    format: "fiv-snapshot",
    schemaVersion: 1,
    importedAt: "2026-11-29T10:00:00.000Z",
    characters: [bareCharacter("A", 0), bareCharacter("B", 0)],
    guilds: [],
  };
  assertEquals(summarise(snapshot), "2 characters · 0 guilds · 0 item stacks · 0c");
});

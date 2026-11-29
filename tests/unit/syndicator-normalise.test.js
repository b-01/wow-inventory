import { assert, assertEquals, assertStrictEquals, assertThrows } from "@std/assert";
import { parseLua } from "../../js/lua-parser.js";
import {
  ImportError,
  NO_CHARACTERS_MESSAGE,
  normalise,
  NOT_SYNDICATOR_MESSAGE,
} from "../../js/syndicator.js";

const META = { importedAt: "2026-11-29T00:00:00.000Z" };

/**
 * Normalises a SYNDICATOR_DATA table written in Lua.
 * @param {string} data the Lua table text for SYNDICATOR_DATA
 */
function run(data) {
  return normalise(parseLua(`SYNDICATOR_DATA = ${data}`), META);
}

/**
 * Normalises one character and returns it.
 * @param {string} fields the Lua fields of the character's table
 */
function character(fields) {
  return run(`{ Characters = { ["X-Realm"] = { ${fields} } } }`).snapshot.characters[0];
}

Deno.test("throws ImportError when SYNDICATOR_DATA is missing", () => {
  assertThrows(
    () => normalise(parseLua("SYNDICATOR_CONFIG = {}"), META),
    ImportError,
    NOT_SYNDICATOR_MESSAGE,
  );
});

Deno.test("throws ImportError when there are no characters", () => {
  assertThrows(() => run("{ Characters = {} }"), ImportError, NO_CHARACTERS_MESSAGE);
});

Deno.test("maps character details", () => {
  const c = run(`{ Characters = { ["Night Owl-Realm"] = {
    details = { character = "Night Owl", realm = "Realm", className = "DRUID", race = "NightElf",
      faction = "Alliance", guild = "G-Realm", show = { inventory = true } },
    money = 975829 } } }`).snapshot.characters[0];
  assertEquals(c.id, "Night Owl-Realm");
  assertEquals(c.name, "Night Owl");
  assertEquals(c.realm, "Realm");
  assertEquals(c.classToken, "DRUID");
  assertEquals(c.className, "Druid");
  assertEquals(c.race, "Night Elf");
  assertEquals(c.faction, "Alliance");
  assertEquals(c.guildId, "G-Realm");
  assertEquals(c.hidden, false);
  assertEquals(c.money, 975829);
});

Deno.test("maps Scourge to Undead", () => {
  assertEquals(character('details = { race = "Scourge" }').race, "Undead");
});

Deno.test("hidden is true when show.inventory is false", () => {
  assertEquals(character("details = { show = { inventory = false } }").hidden, true);
});

Deno.test("maps bag containers and drops empty bags", () => {
  const c = character(`bags = {
    { { itemID = 1 }, {} }, {}, {}, {}, {}, { {} }, { {} } }`);
  assertEquals(c.bags.map(({ id, label }) => ({ id, label })), [
    { id: 0, label: "Backpack" },
    { id: 5, label: "Reagent Bag" },
    { id: -2, label: "Keyring" },
  ]);
  assertEquals(c.bags[0].slots[0]?.itemId, 1);
  assertStrictEquals(c.bags[0].slots[1], null);
});

Deno.test("names unknown bag positions Container N", () => {
  const c = character("bags = { {}, {}, {}, {}, {}, {}, {}, { {} } }");
  assertEquals(c.bags, [{ id: 7, label: "Container 7", slots: [null] }]);
});

Deno.test("maps bank tabs, using the stored name or Tab N", () => {
  const c = character(`bankTabs = {
    { name = "Stash", slots = { { itemID = 1 } } }, { slots = { {}, {} } } }`);
  assertEquals(c.bank?.map(({ id, label }) => ({ id, label })), [
    { id: 1, label: "Stash" },
    { id: 2, label: "Tab 2" },
  ]);
  assertEquals(c.bank?.map((tab) => tab.slots.length), [1, 2]);
});

Deno.test("an empty bankTabs means the bank was never recorded", () => {
  assertStrictEquals(character("bankTabs = {}").bank, undefined);
});

Deno.test("shifts equipped slots by one", () => {
  const c = character(`equipped = {
    [1] = { itemID = 100 }, [2] = { itemID = 101 }, [19] = { itemID = 118 },
    [20] = {}, [21] = { itemID = 120 } }`);
  assertEquals(Object.keys(c.equipped), ["1", "18"]);
  assertEquals(c.equipped[1].itemId, 101);
  assertEquals(c.equipped[18].itemId, 118);
});

Deno.test("maps mail with expiry", () => {
  const c = character("mail = { { itemID = 4234, itemCount = 8, expirationTime = 1798501061 } }");
  assertEquals(c.mail.length, 1);
  assertEquals(c.mail[0].count, 8);
  assertEquals(c.mail[0].expiresAt, "2026-12-28T23:37:41.000Z");
});

Deno.test("survives missing and wrongly typed fields", () => {
  const { characters } = run(`{ Characters = {
    ["Bare-Realm"] = {},
    ["Odd-Realm"] = { details = "x", money = "abc", bags = 5, bankTabs = 3, equipped = true,
      mail = "x" },
    ["Junk-Realm"] = { details = { show = 1 }, bags = { "x", { "y" } }, bankTabs = { "z" },
      mail = { 1, { itemID = 7 } } },
    ["Nodash"] = {},
  } }`).snapshot;
  assertEquals(characters, [
    {
      id: "Bare-Realm",
      name: "Bare",
      realm: "Realm",
      hidden: false,
      money: 0,
      bags: [],
      equipped: {},
      mail: [],
    },
    {
      id: "Junk-Realm",
      name: "Junk",
      realm: "Realm",
      hidden: false,
      money: 0,
      bags: [{ id: 1, label: "Bag 1", slots: [null] }],
      equipped: {},
      mail: [{ itemId: 7, count: 1, name: "Item #7" }],
    },
    {
      id: "Nodash",
      name: "Nodash",
      realm: "",
      hidden: false,
      money: 0,
      bags: [],
      equipped: {},
      mail: [],
    },
    {
      id: "Odd-Realm",
      name: "Odd",
      realm: "Realm",
      hidden: false,
      money: 0,
      bags: [],
      equipped: {},
      mail: [],
    },
  ]);
});

Deno.test("sorts characters by name", () => {
  const { characters } = run('{ Characters = { ["Zed-R"] = {}, ["Amy-R"] = {}, ["Mo-R"] = {} } }')
    .snapshot;
  assertEquals(characters.map((c) => c.name), ["Amy", "Mo", "Zed"]);
});

Deno.test("maps a guild without bank data", () => {
  const { guilds } = run(`{ Characters = { ["A-Realm"] = {} }, Guilds = { ["G-Realm"] = {
    details = { guild = "G", realm = "Realm", faction = "Alliance", visited = false },
    money = 0, bank = {} } } }`).snapshot;
  assertEquals(guilds, [{
    id: "G-Realm",
    name: "G",
    realm: "Realm",
    faction: "Alliance",
    money: 0,
    tabs: [],
  }]);
});

Deno.test("maps guild bank tabs in the bankTabs shape", () => {
  const { guilds } = run(`{ Characters = { ["A-Realm"] = {} }, Guilds = { ["G-Realm"] = {
    details = { guild = "G", realm = "Realm" }, money = 1234,
    bank = { { name = "Mats", iconTexture = 133784, slots = { { itemID = 2589, itemCount = 20 }, {} } },
      { slots = {} } } } } }`).snapshot;
  assertEquals(guilds[0].money, 1234);
  assertEquals(guilds[0].tabs, [
    {
      index: 1,
      name: "Mats",
      iconFileId: 133784,
      slots: [{ itemId: 2589, count: 20, name: "Item #2589" }, null],
    },
    { index: 2, slots: [] },
  ]);
});

Deno.test("reports unknown keys", () => {
  const { unknownKeys } = run(
    `{ Foo = 1, Characters = { ["X-Realm"] = { newThing = 1, money = 1 } },
    Guilds = { ["G-Realm"] = { extra = {} } } }`,
  );
  assertEquals(unknownKeys, {
    data: ["Foo"],
    characters: { "X-Realm": ["newThing"] },
    guilds: { "G-Realm": ["extra"] },
  });
});

Deno.test("a character keyed __proto__ stays an ordinary key in unknownKeys", () => {
  const { snapshot, unknownKeys } = run('{ Characters = { ["__proto__"] = { newThing = 1 } } }');
  assertEquals(snapshot.characters[0].id, "__proto__");
  assert(Object.hasOwn(unknownKeys.characters, "__proto__"));
  assertStrictEquals(Object.getPrototypeOf(unknownKeys.characters), Object.prototype);
  assertEquals(unknownKeys.characters["__proto__"], ["newThing"]);
});

Deno.test("reports no unknown keys when all keys are known", () => {
  const { unknownKeys } = run(
    `{ Version = 2, Warband = {}, Guilds = {}, Characters = { ["X-Realm"] = {
    details = {}, money = 0, bags = {}, bankTabs = {}, equipped = {}, mail = {}, auctions = {},
    currencies = {}, currencyByHeader = {}, void = {}, containerInfo = {}, bank = {} } } }`,
  );
  assertEquals(unknownKeys, { data: [], characters: {}, guilds: {} });
});

Deno.test("copies meta and version", () => {
  const { snapshot } = normalise(
    parseLua('SYNDICATOR_DATA = { Version = 2, Characters = { ["X-Realm"] = {} } }'),
    { importedAt: "2026-11-29T10:00:00.000Z", sourceFileModified: "2026-11-28T22:00:00.000Z" },
  );
  assertEquals(snapshot.format, "fiv-snapshot");
  assertEquals(snapshot.schemaVersion, 1);
  assertEquals(snapshot.importedAt, "2026-11-29T10:00:00.000Z");
  assertEquals(snapshot.sourceFileModified, "2026-11-28T22:00:00.000Z");
  assertEquals(snapshot.syndicatorVersion, 2);
});

Deno.test("money that isn't a whole, non-negative number of copper becomes 0", () => {
  const { snapshot } = run(
    `{ Characters = { ["A-R"] = { money = -5 }, ["B-R"] = { money = 12.5 },
    ["C-R"] = { money = 1e309 }, ["D-R"] = { money = 9007199254740993 } },
    Guilds = { ["G-R"] = { money = -1 } } }`,
  );
  assertEquals(snapshot.characters.map((c) => c.money), [0, 0, 0, 0]);
  assertEquals(snapshot.guilds[0].money, 0);
});

Deno.test("a guild tab icon that isn't a whole number is left out", () => {
  const { guilds } = run(`{ Characters = { ["A-Realm"] = {} }, Guilds = { ["G-Realm"] = {
    bank = { { iconTexture = 1.5, slots = {} } } } } }`).snapshot;
  assertEquals(guilds[0].tabs, [{ index: 1, slots: [] }]);
});

Deno.test("a Syndicator version that is a number but not whole is left out", () => {
  const { snapshot } = run('{ Version = 2.5, Characters = { ["X-Realm"] = {} } }');
  assertEquals(Object.hasOwn(snapshot, "syndicatorVersion"), false);
});

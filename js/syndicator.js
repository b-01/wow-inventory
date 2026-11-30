// Turns the data of the Syndicator addon (SYNDICATOR_DATA in its SavedVariables file) into a
// normalised snapshot. Everything that knows how Syndicator lays out its data lives in this file,
// so a change in Syndicator's format is a fix in one place.

import { fallbackName } from "./items.js";

/** @typedef {import("./lua-parser.js").LuaValue} LuaValue */
/** @typedef {import("./lua-parser.js").LuaTable} LuaTable */
/** @typedef {import("./types.js").Item} Item */
/** @typedef {import("./types.js").Snapshot} Snapshot */
/** @typedef {import("./types.js").Character} Character */
/** @typedef {import("./types.js").Guild} Guild */
/** @typedef {import("./types.js").GuildTab} GuildTab */
/** @typedef {import("./types.js").Container} Container */

/**
 * Keys the normaliser didn't recognise. The debug panel lists them, to help notice when
 * Syndicator changes its format. A character or guild is only listed if it has at least one.
 * @typedef {object} UnknownKeys
 * @property {string[]} data keys of SYNDICATOR_DATA itself
 * @property {Record<string, string[]>} characters by character ID
 * @property {Record<string, string[]>} guilds by guild ID
 */

export const NOT_SYNDICATOR_MESSAGE =
  "This doesn't look like Syndicator's file (no SYNDICATOR_DATA found).";
export const NO_CHARACTERS_MESSAGE =
  "The file has no characters. Log in to each character once with Syndicator enabled.";

/** Thrown when the file was read but isn't usable Syndicator data. The message is shown to the user. */
export class ImportError extends Error {
  /** @param {string} message */
  constructor(message) {
    super(message);
    this.name = "ImportError";
  }
}

/** The keyring's WoW container ID (spec §7). The game doesn't count the keyring as bag space. */
export const KEYRING_ID = -2;

/**
 * The containers in a character's `bags` list, by Lua index, with their WoW container IDs.
 * A container with 0 slots means no bag is equipped in that position.
 */
export const BAG_CONTAINERS = [
  { luaIndex: 1, id: 0, label: "Backpack" },
  { luaIndex: 2, id: 1, label: "Bag 1" },
  { luaIndex: 3, id: 2, label: "Bag 2" },
  { luaIndex: 4, id: 3, label: "Bag 3" },
  { luaIndex: 5, id: 4, label: "Bag 4" },
  { luaIndex: 6, id: 5, label: "Reagent Bag" },
  { luaIndex: 7, id: KEYRING_ID, label: "Keyring" },
];

/** Syndicator keeps the item of WoW inventory slot n at Lua index n + 1 of `equipped`. */
export const EQUIPPED_LUA_OFFSET = 1;
const FIRST_SLOT_ID = 1;
const LAST_SLOT_ID = 19;

/** Display names by class token. Unknown tokens are title-cased instead. */
const CLASS_NAMES = new Map([
  ["WARRIOR", "Warrior"],
  ["PALADIN", "Paladin"],
  ["HUNTER", "Hunter"],
  ["ROGUE", "Rogue"],
  ["PRIEST", "Priest"],
  ["SHAMAN", "Shaman"],
  ["MAGE", "Mage"],
  ["WARLOCK", "Warlock"],
  ["DRUID", "Druid"],
]);

const KNOWN_DATA_KEYS = new Set(["Version", "Characters", "Guilds", "Warband"]);
const KNOWN_CHARACTER_KEYS = new Set([
  "details",
  "money",
  "bags",
  "bankTabs",
  "equipped",
  "mail",
  // Known, but not shown by this site.
  "auctions",
  "currencies",
  "currencyByHeader",
  "void",
  "containerInfo",
  "bank",
]);
const KNOWN_GUILD_KEYS = new Set(["details", "money", "bank"]);

/** Item quality by the colour in older `|cffRRGGBB` item links (lower case). */
const QUALITY_BY_COLOUR = new Map([
  ["9d9d9d", 0],
  ["ffffff", 1],
  ["1eff00", 2],
  ["0070dd", 3],
  ["a335ee", 4],
  ["ff8000", 5],
  ["e6cc80", 6],
  ["00ccff", 7],
]);

/**
 * Reads the item ID, name and quality out of a WoW item link like
 * `|cnIQ1:|Hitem:6948::::::::42:1484::75:::::::|h[Hearthstone]|h|r`.
 * Parts that can't be found are left out.
 * @param {string} link
 * @returns {{ itemId?: number, name?: string, quality?: number }}
 */
export function parseItemLink(link) {
  /** @type {{ itemId?: number, name?: string, quality?: number }} */
  const result = {};
  const id = /\|Hitem:(\d+)/.exec(link);
  if (id) result.itemId = Number(id[1]);
  const name = /\|h\[(.+?)\]\|h/.exec(link);
  if (name) result.name = name[1];
  const forever = /\|cnIQ(\d):/.exec(link);
  if (forever) {
    result.quality = Number(forever[1]);
  } else {
    const colour = /\|cff([0-9a-f]{6})/i.exec(link);
    const quality = colour ? QUALITY_BY_COLOUR.get(colour[1].toLowerCase()) : undefined;
    if (quality !== undefined) result.quality = quality;
  }
  return result;
}

/**
 * What makes one copy of an item differ from another: its enchant, and its bonus IDs. A bonus ID
 * gives the item its random suffix, like "of the Beast", and with it the suffix's stats.
 * @typedef {object} ItemVariant
 * @property {number} [enchantId]
 * @property {number[]} bonusIds
 */

/** A part of an item link that is an ID: a whole number above 0, digits only. */
const LINK_ID = /^[1-9]\d*$/;

/**
 * Reads the enchant and the bonus IDs out of a WoW item link. After `item:` the link has, split
 * by `:`, the item ID, the enchant ID, 4 gems, the old suffix ID, a unique ID, the level, the
 * specialisation, a modifier mask, the item context, how many bonus IDs follow, and the bonus IDs.
 * Modifiers come after them and are left out. A part that doesn't make sense is left out: bonus
 * IDs all together, because some of them alone would give the wrong stats.
 * @param {string | undefined} link
 * @returns {ItemVariant}
 */
export function parseItemVariant(link) {
  /** @type {ItemVariant} */
  const variant = { bonusIds: [] };
  const body = link === undefined ? null : /\|Hitem:([^|]*)/.exec(link);
  if (!body) return variant;
  const parts = body[1].split(":");
  const enchant = parts[1] ?? "";
  if (LINK_ID.test(enchant)) variant.enchantId = Number(enchant);
  const count = parts[12] ?? "";
  if (LINK_ID.test(count)) {
    const ids = parts.slice(13, 13 + Number(count));
    if (ids.length === Number(count) && ids.every((id) => LINK_ID.test(id))) {
      variant.bonusIds = ids.map(Number);
    }
  }
  return variant;
}

/**
 * Turns one Syndicator item record into an Item. Returns null for an empty slot (`{}`), for
 * anything that isn't a table, and for a table with neither an itemID nor a usable item link.
 * @param {LuaValue | undefined} record
 * @returns {Item | null}
 */
export function toItem(record) {
  if (!isTable(record)) return null;
  const link = typeof record.itemLink === "string" ? record.itemLink : undefined;
  const fromLink = link === undefined ? {} : parseItemLink(link);
  const itemId = isWholeNumber(record.itemID) ? record.itemID : fromLink.itemId;
  if (!isWholeNumber(itemId)) return null;

  /** @type {Item} */
  const item = {
    itemId,
    count: isWholeNumber(record.itemCount) && record.itemCount >= 1 ? record.itemCount : 1,
    name: fromLink.name ?? fallbackName(itemId),
  };
  const quality = isWholeNumber(record.quality) ? record.quality : fromLink.quality;
  if (quality !== undefined) item.quality = quality;
  if (link !== undefined) item.link = link;
  if (isWholeNumber(record.iconTexture)) item.iconFileId = record.iconTexture;
  if (typeof record.isBound === "boolean") item.bound = record.isBound;
  if (typeof record.expirationTime === "number") {
    // expirationTime is in Unix seconds. A value too large for a date is left out.
    const expires = new Date(record.expirationTime * 1000);
    if (!Number.isNaN(expires.getTime())) item.expiresAt = expires.toISOString();
  }
  return item;
}

/**
 * Turns the globals of a Syndicator SavedVariables file into a snapshot. Every field is treated
 * as optional: a missing or wrongly typed field gets a safe default instead of failing.
 * @param {LuaTable} globals what parseLua returned for the whole file
 * @param {{ importedAt: string, sourceFileModified?: string }} meta
 * @returns {{ snapshot: Snapshot, unknownKeys: UnknownKeys }}
 */
export function normalise(globals, meta) {
  const data = globals.SYNDICATOR_DATA;
  if (!isTable(data)) throw new ImportError(NOT_SYNDICATOR_MESSAGE);
  const characterEntries = Object.entries(asTable(data.Characters));
  if (characterEntries.length === 0) throw new ImportError(NO_CHARACTERS_MESSAGE);
  const guildEntries = Object.entries(asTable(data.Guilds));

  const characters = characterEntries.map(([id, raw]) => toCharacter(id, asTable(raw)));
  characters.sort((a, b) => a.name.localeCompare(b.name, "en"));

  /** @type {Snapshot} */
  const snapshot = {
    format: "fiv-snapshot",
    schemaVersion: 1,
    importedAt: meta.importedAt,
    characters,
    guilds: guildEntries.map(([id, raw]) => toGuild(id, asTable(raw))),
  };
  if (meta.sourceFileModified !== undefined) {
    snapshot.sourceFileModified = meta.sourceFileModified;
  }
  if (isWholeNumber(data.Version) || typeof data.Version === "string") {
    snapshot.syndicatorVersion = data.Version;
  }

  return {
    snapshot,
    unknownKeys: {
      data: unknownKeysOf(data, KNOWN_DATA_KEYS),
      characters: unknownKeysByEntry(characterEntries, KNOWN_CHARACTER_KEYS),
      guilds: unknownKeysByEntry(guildEntries, KNOWN_GUILD_KEYS),
    },
  };
}

/**
 * @param {string} id Syndicator's key, "Name-Realm"
 * @param {LuaTable} raw
 * @returns {Character}
 */
function toCharacter(id, raw) {
  const details = asTable(raw.details);
  const [keyName, keyRealm] = splitKey(id);
  /** @type {Character} */
  const character = {
    id,
    name: stringOr(details.character, keyName),
    realm: stringOr(details.realm, keyRealm),
    hidden: asTable(details.show).inventory === false,
    money: moneyOf(raw.money),
    bags: toBags(raw.bags),
    equipped: toEquipped(raw.equipped),
    mail: luaList(raw.mail).map(toItem).filter((item) => item !== null),
  };
  if (typeof details.className === "string") {
    character.classToken = details.className;
    character.className = CLASS_NAMES.get(details.className) ?? titleCase(details.className);
  }
  if (typeof details.race === "string") character.race = raceName(details.race);
  if (typeof details.faction === "string") character.faction = details.faction;
  if (typeof details.guild === "string") character.guildId = details.guild;
  const bank = toBank(raw.bankTabs);
  if (bank.length > 0) character.bank = bank;
  return character;
}

/**
 * @param {LuaValue | undefined} value the character's `bags` list
 * @returns {Container[]}
 */
function toBags(value) {
  /** @type {Container[]} */
  const bags = [];
  luaList(value).forEach((bag, i) => {
    const luaIndex = i + 1;
    const known = BAG_CONTAINERS.find((container) => container.luaIndex === luaIndex);
    const id = known?.id ?? luaIndex - 1;
    const slots = luaList(bag).map(toItem);
    if (slots.length > 0) bags.push({ id, label: known?.label ?? `Container ${id}`, slots });
  });
  return bags;
}

/**
 * Tab 1 is the built-in bank, later tabs are bank bags. An empty list means the bank was never
 * opened while Syndicator was running.
 * @param {LuaValue | undefined} value the character's `bankTabs` list
 * @returns {Container[]}
 */
function toBank(value) {
  /** @type {Container[]} */
  const tabs = [];
  luaList(value).forEach((tab, i) => {
    if (!isTable(tab)) return;
    const id = i + 1;
    const label = typeof tab.name === "string" ? tab.name : `Tab ${id}`;
    tabs.push({ id, label, slots: luaList(tab.slots).map(toItem) });
  });
  return tabs;
}

/**
 * @param {LuaValue | undefined} value the character's `equipped` list
 * @returns {Record<number, Item>} keyed by WoW inventory slot ID
 */
function toEquipped(value) {
  const table = asTable(value);
  /** @type {Record<number, Item>} */
  const equipped = {};
  for (let slotId = FIRST_SLOT_ID; slotId <= LAST_SLOT_ID; slotId++) {
    const item = toItem(table[String(slotId + EQUIPPED_LUA_OFFSET)]);
    if (item) equipped[slotId] = item;
  }
  return equipped;
}

/**
 * @param {string} id Syndicator's key, "Guild Name-Realm"
 * @param {LuaTable} raw
 * @returns {Guild}
 */
function toGuild(id, raw) {
  const details = asTable(raw.details);
  const [keyName, keyRealm] = splitKey(id);
  /** @type {Guild} */
  const guild = {
    id,
    name: stringOr(details.guild, keyName),
    realm: stringOr(details.realm, keyRealm),
    money: moneyOf(raw.money),
    tabs: toGuildTabs(raw.bank),
  };
  if (typeof details.faction === "string") guild.faction = details.faction;
  return guild;
}

/**
 * Assumes the guild bank has the same shape as a character's `bankTabs`. That isn't checked
 * against a real file yet, because the sample guild bank was never opened (spec §12 #4).
 * Entries without a `slots` table are skipped.
 * @param {LuaValue | undefined} value the guild's `bank`
 * @returns {GuildTab[]}
 */
function toGuildTabs(value) {
  /** @type {GuildTab[]} */
  const tabs = [];
  luaList(value).forEach((tab, i) => {
    if (!isTable(tab) || !isTable(tab.slots)) return;
    /** @type {GuildTab} */
    const guildTab = { index: i + 1, slots: luaList(tab.slots).map(toItem) };
    if (typeof tab.name === "string") guildTab.name = tab.name;
    if (isWholeNumber(tab.iconTexture)) guildTab.iconFileId = tab.iconTexture;
    tabs.push(guildTab);
  });
  return tabs;
}

/**
 * Reads a Lua list (keys "1", "2", … up to the first gap) into an array. This is the one place
 * that turns Lua's 1-based positions into a JavaScript array. Anything that isn't a table gives
 * an empty list.
 * @param {LuaValue | undefined} value
 * @returns {LuaValue[]}
 */
function luaList(value) {
  /** @type {LuaValue[]} */
  const list = [];
  if (!isTable(value)) return list;
  for (let i = 1; Object.hasOwn(value, String(i)); i++) list.push(value[String(i)]);
  return list;
}

/**
 * @param {LuaValue | undefined} value
 * @returns {value is LuaTable}
 */
function isTable(value) {
  return typeof value === "object" && value !== null;
}

/**
 * @param {LuaValue | undefined} value
 * @returns {LuaTable}
 */
function asTable(value) {
  return isTable(value) ? value : {};
}

/**
 * @param {LuaValue | undefined} value
 * @param {string} fallback
 * @returns {string}
 */
function stringOr(value, fallback) {
  return typeof value === "string" ? value : fallback;
}

/**
 * A snapshot only holds whole numbers that JSON keeps exactly, so that export → import gives the
 * same snapshot. `Infinity`, for example, would come back as `null`.
 * @param {unknown} value
 * @returns {value is number}
 */
function isWholeNumber(value) {
  return Number.isSafeInteger(value);
}

/**
 * @param {LuaValue | undefined} value
 * @returns {number} copper, 0 when the value isn't a whole, non-negative number
 */
function moneyOf(value) {
  return isWholeNumber(value) && value >= 0 ? value : 0;
}

/**
 * Splits "Name-Realm" at the last dash. Without a dash, the whole key is the name.
 * @param {string} key
 * @returns {[string, string]}
 */
function splitKey(key) {
  const dash = key.lastIndexOf("-");
  return dash < 0 ? [key, ""] : [key.slice(0, dash), key.slice(dash + 1)];
}

/**
 * @param {string} token e.g. "DEATHKNIGHT"
 * @returns {string} e.g. "Deathknight"
 */
function titleCase(token) {
  return token.charAt(0).toUpperCase() + token.slice(1).toLowerCase();
}

/**
 * Syndicator stores race tokens like "NightElf". The Undead's token is "Scourge".
 * @param {string} token
 * @returns {string} e.g. "Night Elf"
 */
function raceName(token) {
  if (token === "Scourge") return "Undead";
  return token.replace(/([a-z])([A-Z])/g, "$1 $2");
}

/**
 * @param {LuaTable} table
 * @param {Set<string>} known
 * @returns {string[]}
 */
function unknownKeysOf(table, known) {
  return Object.keys(table).filter((key) => !known.has(key));
}

/**
 * Object.fromEntries keeps a key like "__proto__" as an ordinary key.
 * @param {[string, LuaValue][]} entries
 * @param {Set<string>} known
 * @returns {Record<string, string[]>}
 */
function unknownKeysByEntry(entries, known) {
  return Object.fromEntries(
    entries
      .map((
        [id, raw],
      ) => /** @type {[string, string[]]} */ ([id, unknownKeysOf(asTable(raw), known)]))
      .filter(([, keys]) => keys.length > 0),
  );
}

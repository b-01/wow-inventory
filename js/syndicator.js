// Turns the data of the Syndicator addon (SYNDICATOR_DATA in its SavedVariables file) into a
// normalised snapshot. Everything that knows how Syndicator lays out its data lives in this file,
// so a change in Syndicator's format is a fix in one place.

/** @typedef {import("./lua-parser.js").LuaValue} LuaValue */
/** @typedef {import("./lua-parser.js").LuaTable} LuaTable */
/** @typedef {import("./types.js").Item} Item */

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
 * Turns one Syndicator item record into an Item. Returns null for an empty slot (`{}`), for
 * anything that isn't a table, and for a table with neither an itemID nor a usable item link.
 * @param {LuaValue | undefined} record
 * @returns {Item | null}
 */
export function toItem(record) {
  if (!isTable(record)) return null;
  const link = typeof record.itemLink === "string" ? record.itemLink : undefined;
  const fromLink = link === undefined ? {} : parseItemLink(link);
  const itemId = typeof record.itemID === "number" ? record.itemID : fromLink.itemId;
  if (itemId === undefined) return null;

  /** @type {Item} */
  const item = {
    itemId,
    count: typeof record.itemCount === "number" ? record.itemCount : 1,
    name: fromLink.name ?? `Item #${itemId}`,
  };
  const quality = typeof record.quality === "number" ? record.quality : fromLink.quality;
  if (quality !== undefined) item.quality = quality;
  if (link !== undefined) item.link = link;
  if (typeof record.iconTexture === "number") item.iconFileId = record.iconTexture;
  if (typeof record.isBound === "boolean") item.bound = record.isBound;
  if (typeof record.expirationTime === "number") {
    // expirationTime is in Unix seconds. A value too large for a date is left out.
    const expires = new Date(record.expirationTime * 1000);
    if (!Number.isNaN(expires.getTime())) item.expiresAt = expires.toISOString();
  }
  return item;
}

/**
 * @param {LuaValue | undefined} value
 * @returns {value is LuaTable}
 */
function isTable(value) {
  return typeof value === "object" && value !== null;
}

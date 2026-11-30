// Checks that a value is a valid snapshot and builds the one-line summary shown after an
// import. Both the import and the saved data in the browser go through validateSnapshot, so the
// rest of the site can trust a snapshot's shape.

import { formatMoney } from "./money.js";

/** @typedef {import("./types.js").Snapshot} Snapshot */
/** @typedef {import("./types.js").Item} Item */

export const DAMAGED_SNAPSHOT_MESSAGE =
  "This snapshot file is damaged or incomplete. Export it again and import the new file.";
export const OTHER_VERSION_MESSAGE =
  "This snapshot was made by a different version of this site. Export it again and import the new file.";

/** Thrown when a value isn't a usable snapshot. The message is shown to the user. */
export class SnapshotError extends Error {
  /** @param {string} message */
  constructor(message) {
    super(message);
    this.name = "SnapshotError";
  }
}

const FIRST_SLOT_ID = 1;
const LAST_SLOT_ID = 19;

/**
 * Checks every field of a snapshot. Extra keys are allowed and kept.
 * @param {unknown} value e.g. what JSON.parse returned
 * @returns {Snapshot} the same object, when it is valid
 * @throws {SnapshotError}
 */
export function validateSnapshot(value) {
  if (!isObject(value) || value.format !== "fiv-snapshot") {
    throw new SnapshotError(DAMAGED_SNAPSHOT_MESSAGE);
  }
  if (value.schemaVersion !== 1) throw new SnapshotError(OTHER_VERSION_MESSAGE);
  const valid = typeof value.importedAt === "string" &&
    optional(value.sourceFileModified, isString) &&
    optional(value.syndicatorVersion, (v) => isWhole(v) || isString(v)) &&
    isArrayOf(value.characters, isCharacter) &&
    isArrayOf(value.guilds, isGuild);
  if (!valid) throw new SnapshotError(DAMAGED_SNAPSHOT_MESSAGE);
  return /** @type {Snapshot} */ (value);
}

/**
 * Builds a summary like "4 characters · 1 guild · 210 item stacks · 103g 40s 32c". The gold is
 * the characters' gold only; guild gold isn't counted, as in the Overview's total by default.
 * @param {Snapshot} snapshot
 * @returns {string}
 */
export function summarise(snapshot) {
  let stacks = 0;
  let copper = 0;
  for (const character of snapshot.characters) {
    copper += character.money;
    for (const container of [...character.bags, ...(character.bank ?? [])]) {
      stacks += filledSlots(container.slots);
    }
    stacks += Object.keys(character.equipped).length + character.mail.length;
  }
  for (const guild of snapshot.guilds) {
    for (const tab of guild.tabs) stacks += filledSlots(tab.slots);
  }
  return [
    plural(snapshot.characters.length, "character"),
    plural(snapshot.guilds.length, "guild"),
    plural(stacks, "item stack"),
    formatMoney(copper),
  ].join(" · ");
}

/**
 * @param {(Item | null)[]} slots
 * @returns {number}
 */
function filledSlots(slots) {
  return slots.filter((slot) => slot !== null).length;
}

/**
 * @param {number} n
 * @param {string} word
 * @returns {string}
 */
function plural(n, word) {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

/**
 * @param {unknown} value
 * @returns {boolean}
 */
function isCharacter(value) {
  return isObject(value) &&
    isString(value.id) && isString(value.name) && isString(value.realm) &&
    optional(value.classToken, isString) &&
    optional(value.className, isString) &&
    optional(value.race, isString) &&
    optional(value.faction, isString) &&
    optional(value.guildId, isString) &&
    typeof value.hidden === "boolean" &&
    isMoney(value.money) &&
    isArrayOf(value.bags, isContainer) &&
    optional(value.bank, (bank) => isArrayOf(bank, isContainer)) &&
    isEquipped(value.equipped) &&
    isArrayOf(value.mail, isItem);
}

/**
 * An object keyed by WoW inventory slot IDs "1" to "19", holding Items.
 * @param {unknown} value
 * @returns {boolean}
 */
function isEquipped(value) {
  return isObject(value) && Object.entries(value).every(([key, item]) => {
    const slotId = Number(key);
    return String(slotId) === key && isWhole(slotId) && slotId >= FIRST_SLOT_ID &&
      slotId <= LAST_SLOT_ID && isItem(item);
  });
}

/**
 * @param {unknown} value
 * @returns {boolean}
 */
function isContainer(value) {
  return isObject(value) && isWhole(value.id) && isString(value.label) && isSlots(value.slots);
}

/**
 * @param {unknown} value
 * @returns {boolean}
 */
function isGuild(value) {
  return isObject(value) &&
    isString(value.id) && isString(value.name) && isString(value.realm) &&
    optional(value.faction, isString) &&
    isMoney(value.money) &&
    isArrayOf(value.tabs, isGuildTab);
}

/**
 * @param {unknown} value
 * @returns {boolean}
 */
function isGuildTab(value) {
  return isObject(value) &&
    isWhole(value.index) &&
    optional(value.name, isString) &&
    optional(value.iconFileId, isWhole) &&
    isSlots(value.slots);
}

/**
 * A list of slots: an Item, or null for an empty slot.
 * @param {unknown} value
 * @returns {boolean}
 */
function isSlots(value) {
  return isArrayOf(value, (slot) => slot === null || isItem(slot));
}

/**
 * @param {unknown} value
 * @returns {boolean}
 */
function isItem(value) {
  return isObject(value) &&
    isWhole(value.itemId) &&
    isWhole(value.count) && value.count >= 1 &&
    isString(value.name) &&
    optional(value.quality, isWhole) &&
    optional(value.iconFileId, isWhole) &&
    optional(value.link, isString) &&
    optional(value.expiresAt, isString) &&
    optional(value.bound, (bound) => typeof bound === "boolean");
}

/**
 * Whole copper, never negative.
 * @param {unknown} value
 * @returns {boolean}
 */
function isMoney(value) {
  return isWhole(value) && value >= 0;
}

/**
 * A whole number that JSON keeps exactly.
 * @param {unknown} value
 * @returns {value is number}
 */
function isWhole(value) {
  return Number.isSafeInteger(value);
}

/**
 * @param {unknown} value
 * @returns {value is string}
 */
function isString(value) {
  return typeof value === "string";
}

/**
 * A plain object, not an array and not null.
 * @param {unknown} value
 * @returns {value is Record<string, unknown>}
 */
function isObject(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * @param {unknown} value
 * @param {(item: unknown) => boolean} check
 * @returns {boolean}
 */
function isArrayOf(value, check) {
  return Array.isArray(value) && value.every(check);
}

/**
 * A field that is either missing or passes the check.
 * @param {unknown} value
 * @param {(value: unknown) => boolean} check
 * @returns {boolean}
 */
function optional(value, check) {
  return value === undefined || check(value);
}

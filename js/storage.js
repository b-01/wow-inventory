// The only place that touches localStorage. Browsers can refuse access, run out of space or hold
// data an older version of the site wrote, so every access is inside try/catch and no function
// here throws.

import { normaliseSettings } from "./settings.js";
import { validateSnapshot } from "./snapshot.js";
import { isItemInfo } from "./wowhead.js";

/** @typedef {import("./types.js").Snapshot} Snapshot */
/** @typedef {import("./settings.js").Settings} Settings */
/** @typedef {import("./wowhead.js").ItemInfo} ItemInfo */

/**
 * @typedef {{ status: "empty" } | { status: "ok", snapshot: Snapshot } | { status: "unreadable" }}
 *   LoadResult
 */

/** @typedef {{ ok: true } | { ok: false, reason: "full" | "unavailable" }} SaveResult */

/** The normalised snapshot as JSON, never the raw Lua (spec §6.2). */
export const SNAPSHOT_KEY = "fiv.snapshot.v1";
/** The Wowhead item cache (spec §6.2). */
export const ITEM_CACHE_KEY = "fiv.items.v1";
/** Wowhead data older than this is asked for again (spec §6.2). */
export const ITEM_CACHE_DAYS = 30;

const DAY_MS = 24 * 60 * 60 * 1000;
/** An item ID as a cache key: a whole number from 1, written without leading zeros. */
const ITEM_ID_KEY = /^[1-9][0-9]*$/;
/** The settings (spec §6.11). "Delete all data" keeps them. */
export const SETTINGS_KEY = "fiv.settings.v1";

/**
 * Some browsers throw on the mere access to localStorage, for example when the site's data is
 * blocked.
 * @returns {Storage | null}
 */
export function openStorage() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

/**
 * Data that isn't valid JSON or isn't a valid snapshot of this version is "unreadable". If the
 * storage can't be read at all, there is no data to show, so that is "empty".
 * @param {Storage | null} storage
 * @returns {LoadResult}
 */
export function loadSnapshot(storage) {
  /** @type {string | null} */
  let text = null;
  try {
    text = storage?.getItem(SNAPSHOT_KEY) ?? null;
  } catch {
    return { status: "empty" };
  }
  if (text === null) return { status: "empty" };
  try {
    return { status: "ok", snapshot: validateSnapshot(JSON.parse(text)) };
  } catch {
    return { status: "unreadable" };
  }
}

/**
 * @param {Storage | null} storage
 * @param {Snapshot} snapshot
 * @returns {SaveResult}
 */
export function saveSnapshot(storage, snapshot) {
  if (storage === null) return { ok: false, reason: "unavailable" };
  try {
    storage.setItem(SNAPSHOT_KEY, JSON.stringify(snapshot));
    return { ok: true };
  } catch (error) {
    return { ok: false, reason: isQuotaError(error) ? "full" : "unavailable" };
  }
}

/**
 * Missing settings, broken JSON or storage that can't be read all give the defaults, so a bad
 * value never stops the page from working.
 * @param {Storage | null} storage
 * @returns {Settings}
 */
export function loadSettings(storage) {
  try {
    const text = storage?.getItem(SETTINGS_KEY) ?? null;
    return normaliseSettings(text === null ? null : JSON.parse(text));
  } catch {
    return normaliseSettings(null);
  }
}

/**
 * @param {Storage | null} storage
 * @param {Settings} settings
 * @returns {SaveResult}
 */
export function saveSettings(storage, settings) {
  if (storage === null) return { ok: false, reason: "unavailable" };
  try {
    storage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    return { ok: true };
  } catch (error) {
    return { ok: false, reason: isQuotaError(error) ? "full" : "unavailable" };
  }
}

/**
 * Reads the item cache. Entries that aren't usable, are older than ITEM_CACHE_DAYS at `now` or are
 * dated after `now` are left out, and a cache that can't be read is empty: it is only a shortcut,
 * so nothing is lost. A date after `now` comes from a wrong clock or a hand edit and would never
 * expire. Only the four known fields of an entry are kept, so nothing else in the stored text
 * reaches the page or a later save.
 * @param {Storage | null} storage
 * @param {number} now milliseconds since 1970
 * @returns {Map<number, ItemInfo>}
 */
export function loadItemCache(storage, now) {
  /** @type {Map<number, ItemInfo>} */
  const cache = new Map();
  /** @type {unknown} */
  let stored;
  try {
    stored = JSON.parse(storage?.getItem(ITEM_CACHE_KEY) ?? "{}");
  } catch {
    return cache;
  }
  if (typeof stored !== "object" || stored === null || Array.isArray(stored)) return cache;
  // Object.entries lists a "__proto__" key like any other, so the key check drops it.
  for (const [key, entry] of Object.entries(stored)) {
    if (!ITEM_ID_KEY.test(key) || !isItemInfo(entry)) continue;
    const { name, quality, icon, fetchedAt } = entry;
    if (fetchedAt > now || now - fetchedAt > ITEM_CACHE_DAYS * DAY_MS) continue;
    const itemId = Number(key);
    if (Number.isSafeInteger(itemId)) cache.set(itemId, { name, quality, icon, fetchedAt });
  }
  return cache;
}

/**
 * @param {Storage | null} storage
 * @param {Map<number, ItemInfo>} cache
 * @returns {SaveResult}
 */
export function saveItemCache(storage, cache) {
  if (storage === null) return { ok: false, reason: "unavailable" };
  try {
    storage.setItem(ITEM_CACHE_KEY, JSON.stringify(Object.fromEntries(cache)));
    return { ok: true };
  } catch (error) {
    return { ok: false, reason: isQuotaError(error) ? "full" : "unavailable" };
  }
}

/**
 * Asks the browser to keep the site's data instead of deleting it when space runs low or the site
 * isn't visited for a while. Firefox shows a prompt for it, so it is asked only when the data
 * isn't kept yet. A browser that says no, has no `navigator.storage` or fails gives false: the
 * data is still saved, it may only be deleted sooner.
 * @param {Partial<Pick<StorageManager, "persist" | "persisted">> | undefined} manager
 *   `navigator.storage`
 * @returns {Promise<boolean>} whether the browser keeps the data
 */
export async function askToKeepData(manager) {
  try {
    if (manager?.persisted === undefined || manager.persist === undefined) return false;
    if (await manager.persisted()) return true;
    return await manager.persist();
  } catch {
    return false;
  }
}

/** @param {Storage | null} storage */
export function clearItemCache(storage) {
  remove(storage, ITEM_CACHE_KEY);
}

/**
 * Removes the snapshot and the item cache. Settings stay (spec §5.4).
 * @param {Storage | null} storage
 */
export function deleteAllData(storage) {
  remove(storage, SNAPSHOT_KEY);
  remove(storage, ITEM_CACHE_KEY);
}

/**
 * @param {Storage | null} storage
 * @param {string} key
 */
function remove(storage, key) {
  try {
    storage?.removeItem(key);
  } catch {
    // Nothing can be removed from storage the browser refuses access to.
  }
}

/**
 * Browsers throw a DOMException named "QuotaExceededError" when localStorage is full.
 * @param {unknown} error
 * @returns {boolean}
 */
function isQuotaError(error) {
  return typeof error === "object" && error !== null && "name" in error &&
    error.name === "QuotaExceededError";
}

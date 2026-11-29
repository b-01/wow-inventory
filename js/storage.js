// The only place that touches localStorage. Browsers can refuse access, run out of space or hold
// data an older version of the site wrote, so every access is inside try/catch and no function
// here throws.

import { validateSnapshot } from "./snapshot.js";

/** @typedef {import("./types.js").Snapshot} Snapshot */

/**
 * @typedef {{ status: "empty" } | { status: "ok", snapshot: Snapshot } | { status: "unreadable" }}
 *   LoadResult
 */

/** @typedef {{ ok: true } | { ok: false, reason: "full" | "unavailable" }} SaveResult */

/** The normalised snapshot as JSON, never the raw Lua (spec §6.2). */
export const SNAPSHOT_KEY = "fiv.snapshot.v1";
/** The Wowhead item cache (spec §6.2). Phase 7 fills it. */
export const ITEM_CACHE_KEY = "fiv.items.v1";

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

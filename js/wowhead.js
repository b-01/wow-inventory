// The only place that knows Wowhead's addresses and answers (spec §3, §6.10): the item page, the
// item data, the icons and the tooltip script. Wowhead's answers are checked here before the site
// uses them, and their `tooltip` HTML is never read.

import { fallbackName } from "./items.js";

/** @typedef {import("./types.js").Snapshot} Snapshot */
/** @typedef {import("./types.js").Item} Item */
/** @typedef {import("./types.js").Container} Container */

/** @typedef {{ name: string, quality: number, icon: string, fetchedAt: number }} ItemInfo */

/** @typedef {"small" | "medium" | "large"} IconSize */

/** Wowhead's tooltip script. It shows Forever tooltips on links to the item page (spec §6.10). */
export const TOOLTIP_SCRIPT_URL = "https://wow.zamimg.com/js/tooltips.js";

/**
 * Set as `window.whTooltips` before the script loads, so it leaves the tiles' colours, icons and
 * text alone (spec §6.10).
 */
export const TOOLTIP_SETTINGS = Object.freeze(
  /** @type {const} */ ({ colorLinks: false, iconizeLinks: false, renameLinks: false }),
);

/** An icon name becomes part of an address, so it may only hold these characters. */
const ICON_NAME = /^[A-Za-z0-9_-]{1,100}$/;

/**
 * @param {number} itemId
 * @returns {string} the item's page on Wowhead
 */
export function itemPageUrl(itemId) {
  return `https://www.wowhead.com/forever/item=${itemId}`;
}

/**
 * `dataEnv=16` is Forever (spec §3).
 * @param {number} itemId
 * @returns {string} where Wowhead answers with the item's name, quality and icon as JSON
 */
export function itemDataUrl(itemId) {
  return `https://nether.wowhead.com/tooltip/item/${itemId}?dataEnv=16&locale=0`;
}

/**
 * @param {string} icon an icon name that passed readItemInfo or isItemInfo
 * @param {IconSize} size small is 18 px, medium 36 px, large 56 px
 * @returns {string}
 */
export function iconUrl(icon, size) {
  return `https://wow.zamimg.com/images/wow/icons/${size}/${icon}.jpg`;
}

/**
 * Takes the name, quality and icon from Wowhead's answer, if all three are usable. An unknown
 * item's answer (`{"error": …}`) or any odd answer gives null.
 * @param {unknown} answer Wowhead's JSON, parsed
 * @param {number} fetchedAt milliseconds since 1970
 * @returns {ItemInfo | null}
 */
export function readItemInfo(answer, fetchedAt) {
  if (typeof answer !== "object" || answer === null || Array.isArray(answer)) return null;
  const { name, quality, icon } = /** @type {Record<string, unknown>} */ (answer);
  const info = { name, quality, icon, fetchedAt };
  return isItemInfo(info) ? info : null;
}

/**
 * Checks an entry read back from the item cache: the same checks as Wowhead's answer, and
 * `fetchedAt` is a time.
 * @param {unknown} value
 * @returns {value is ItemInfo}
 */
export function isItemInfo(value) {
  if (typeof value !== "object" || value === null) return false;
  const { name, quality, icon, fetchedAt } = /** @type {Record<string, unknown>} */ (value);
  return typeof name === "string" && name !== "" &&
    typeof quality === "number" && Number.isInteger(quality) && quality >= 0 && quality <= 7 &&
    typeof icon === "string" && ICON_NAME.test(icon) &&
    typeof fetchedAt === "number" && Number.isFinite(fetchedAt) && fetchedAt >= 0;
}

/** At most this many requests to Wowhead run at once (spec §6.10). */
export const ITEM_REQUEST_LIMIT = 6;

/**
 * A request that takes longer counts as failed, so one that never answers doesn't hold one of the
 * ITEM_REQUEST_LIMIT places until the page is loaded again.
 */
export const ITEM_REQUEST_TIMEOUT_MS = 10_000;

/**
 * @typedef {object} ItemInfoLoader
 * @property {(itemIds: number[]) => void} request asks Wowhead for the items that aren't cached,
 *   under way or failed in this page load. They go before the items still waiting from earlier
 *   requests, in the given order, because they are the ones on screen now.
 * @property {(itemId: number) => ItemInfo | undefined} info
 * @property {() => void} clear empties the cache, forgets failed and waiting items, and drops
 *   answers that arrive later
 */

/**
 * @typedef {object} ItemInfoLoaderOptions
 * @property {Map<number, ItemInfo>} cache filled with each good answer; app.js saves it
 * @property {(url: string, signal: AbortSignal) => Promise<Response>} fetch has to fail when the
 *   signal is aborted, as the browser's fetch does with `{ signal }`
 * @property {number} timeoutMs how long a request may take before it is aborted
 * @property {() => number} now milliseconds since 1970
 * @property {(itemId: number) => void} onLoaded runs after an item is added to the cache
 * @property {() => void} onIdle runs whenever the last request ends and nothing waits, even if
 *   every request failed
 */

/**
 * A queue of requests for item data. Each item is asked for once per page load: an unknown item
 * or a failed request isn't asked again until the page is loaded again, so an offline browser
 * doesn't retry in a loop. A request that takes longer than `timeoutMs` fails too. Never throws.
 * @param {ItemInfoLoaderOptions} options
 * @returns {ItemInfoLoader}
 */
export function createItemInfoLoader({ cache, fetch, timeoutMs, now, onLoaded, onIdle }) {
  /** @type {number[]} */
  const waiting = [];
  /** Every item queued since the page loaded or since clear(), whatever became of it. */
  const asked = new Set();
  let running = 0;
  /** Goes up with each clear(), so answers to older requests are dropped. */
  let generation = 0;

  function startWaiting() {
    while (running < ITEM_REQUEST_LIMIT && waiting.length > 0) {
      const itemId = /** @type {number} */ (waiting.shift());
      running += 1;
      load(itemId, generation).then(() => {
        running -= 1;
        startWaiting();
        if (running === 0 && waiting.length === 0) onIdle();
      });
    }
  }

  /**
   * @param {number} itemId
   * @param {number} startedIn the generation the request started in
   */
  async function load(itemId, startedIn) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(itemDataUrl(itemId), controller.signal);
      if (!response.ok) return;
      const info = readItemInfo(await response.json(), now());
      if (info === null || startedIn !== generation) return;
      cache.set(itemId, info);
      onLoaded(itemId);
    } catch {
      // The request failed, took too long or the answer isn't JSON. The item keeps its initials.
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    request(itemIds) {
      /** @type {number[]} */
      const first = [];
      for (const itemId of itemIds) {
        if (cache.has(itemId)) continue;
        // An item still waiting moves up. One that is under way or failed isn't asked again.
        const at = waiting.indexOf(itemId);
        if (at !== -1) waiting.splice(at, 1);
        else if (asked.has(itemId)) continue;
        asked.add(itemId);
        first.push(itemId);
      }
      waiting.unshift(...first);
      startWaiting();
    },
    info: (itemId) => cache.get(itemId),
    clear() {
      cache.clear();
      asked.clear();
      waiting.length = 0;
      generation += 1;
    },
  };
}

/**
 * A copy of the snapshot where Wowhead fills in what the file doesn't have (spec §6.10, §12 #8):
 * an item still named "Item #<id>" takes Wowhead's name, and an item without a quality takes
 * Wowhead's quality. Everything else stays as the file has it, and the snapshot itself is left
 * unchanged.
 * @param {Snapshot} snapshot
 * @param {(itemId: number) => ItemInfo | undefined} infoOf
 * @returns {Snapshot}
 */
export function withWowheadNames(snapshot, infoOf) {
  /**
   * @param {Item} item
   * @returns {Item}
   */
  const named = (item) => {
    const info = infoOf(item.itemId);
    if (info === undefined) return item;
    const name = item.name === fallbackName(item.itemId) ? info.name : item.name;
    const quality = item.quality ?? info.quality;
    return name === item.name && quality === item.quality ? item : { ...item, name, quality };
  };
  /** @param {(Item | null)[]} slots */
  const namedSlots = (slots) => slots.map((slot) => slot === null ? null : named(slot));
  /**
   * @param {Container} container
   * @returns {Container}
   */
  const namedContainer = (container) => ({ ...container, slots: namedSlots(container.slots) });

  return {
    ...snapshot,
    characters: snapshot.characters.map((character) => ({
      ...character,
      bags: character.bags.map(namedContainer),
      ...(character.bank === undefined ? {} : { bank: character.bank.map(namedContainer) }),
      equipped: Object.fromEntries(
        Object.entries(character.equipped).map(([slot, item]) => [slot, named(item)]),
      ),
      mail: character.mail.map(named),
    })),
    guilds: snapshot.guilds.map((guild) => ({
      ...guild,
      tabs: guild.tabs.map((tab) => ({ ...tab, slots: namedSlots(tab.slots) })),
    })),
  };
}

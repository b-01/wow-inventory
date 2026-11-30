// The only place that knows Wowhead's addresses and answers (spec §3, §6.10): the item page, the
// item data, the icons and the tooltip script. Wowhead's answers are checked here before the site
// uses them. Their `tooltip` HTML is only read here, for the item's stats, and turned into plain
// text lines; it never goes on the page.

import { fallbackName } from "./items.js";

/** @typedef {import("./types.js").Snapshot} Snapshot */
/** @typedef {import("./types.js").Item} Item */
/** @typedef {import("./types.js").Container} Container */
/** @typedef {import("./syndicator.js").ItemVariant} ItemVariant */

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
 * The bonus IDs and the enchant the way Wowhead takes them: in the item data address, and in the
 * `data-wowhead` attribute its tooltip script reads from a link.
 * @param {ItemVariant} variant
 * @returns {string} e.g. "bonus=12752&ench=8487", or "" when the item has neither
 */
export function itemVariantParams(variant) {
  /** @type {string[]} */
  const params = [];
  if (variant.bonusIds.length > 0) params.push(`bonus=${variant.bonusIds.join(":")}`);
  if (variant.enchantId !== undefined) params.push(`ench=${variant.enchantId}`);
  return params.join("&");
}

/**
 * The item data address with the enchant and bonus IDs added, so that Wowhead's tooltip has the
 * stats of this copy of the item: a random suffix's stats and the enchant (spec §6.10). Without
 * them it is the same address as itemDataUrl.
 * @param {number} itemId
 * @param {ItemVariant} variant
 * @returns {string}
 */
export function itemStatsUrl(itemId, variant) {
  const params = itemVariantParams(variant);
  return params === "" ? itemDataUrl(itemId) : `${itemDataUrl(itemId)}&${params}`;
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

/** A longer tooltip isn't read. Real ones are 1 to 3 KB. */
const MAX_TOOLTIP_LENGTH = 20_000;

/** The named character codes Wowhead's tooltips use. */
const NAMED_CHARACTERS = new Map([
  ["amp", "&"],
  ["lt", "<"],
  ["gt", ">"],
  ["quot", '"'],
  ["apos", "'"],
  ["nbsp", " "],
]);

/**
 * Turns character codes like `&lt;` and `&#65;` into the characters. A code it doesn't know stays
 * as it is.
 * @param {string} text
 * @returns {string}
 */
function decodeCharacters(text) {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (code, name) => {
    if (!name.startsWith("#")) return NAMED_CHARACTERS.get(name.toLowerCase()) ?? code;
    const point = name[1] === "x" || name[1] === "X"
      ? parseInt(name.slice(2), 16)
      : Number(name.slice(1));
    return point <= 0x10ffff ? String.fromCodePoint(point) : code;
  });
}

/**
 * Splits tooltip HTML into lines of plain text: a line ends at each `<br>` and table cell. Tags
 * and comments are left out, and empty lines are dropped.
 * @param {string} html
 * @returns {string[]}
 */
function textLines(html) {
  return html.split(/<br\s*\/?>|<\/t[dh]>/i)
    .map((line) => decodeCharacters(line.replace(/<[^>]*>/g, "")).replace(/\s+/g, " ").trim())
    .filter((line) => line !== "");
}

/**
 * Reads the item's stats out of the `tooltip` HTML in Wowhead's answer, as plain text lines in the
 * tooltip's order: weapon damage and speed, armor, "+X Stat" lines, green bonuses and the
 * enchant, then the "Equip:" lines. Wowhead marks where the stats start and end with the comments
 * `<!--rf-->` and `<!--ps-->`; the "Equip:" lines come after them. An item without stats gives an
 * empty list, and an answer without a usable tooltip gives null.
 * @param {unknown} answer Wowhead's JSON, parsed
 * @returns {string[] | null}
 */
export function readItemStats(answer) {
  if (typeof answer !== "object" || answer === null) return null;
  const { tooltip } = /** @type {Record<string, unknown>} */ (answer);
  if (typeof tooltip !== "string" || tooltip.length > MAX_TOOLTIP_LENGTH) return null;
  const start = tooltip.indexOf("<!--rf-->");
  const end = start === -1 ? -1 : tooltip.indexOf("<!--ps-->", start);
  const stats = end === -1 ? [] : textLines(tooltip.slice(start, end));
  const equip = textLines(end === -1 ? tooltip : tooltip.slice(end))
    .filter((line) => line.startsWith("Equip:"));
  return [...stats, ...equip];
}

/**
 * Fetches one of Wowhead's answers and parses it. A request that takes longer than `timeoutMs` is
 * aborted, and so fails.
 * @param {string} url
 * @param {(url: string, signal: AbortSignal) => Promise<Response>} fetch has to fail when the
 *   signal is aborted
 * @param {number} timeoutMs
 * @returns {Promise<unknown>} undefined when Wowhead answers with an error status. Throws when
 *   the request fails or takes too long, or the answer isn't JSON.
 */
async function fetchAnswer(url, fetch, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, controller.signal);
    return response.ok ? await response.json() : undefined;
  } finally {
    clearTimeout(timer);
  }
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
    try {
      const info = readItemInfo(await fetchAnswer(itemDataUrl(itemId), fetch, timeoutMs), now());
      if (info === null || startedIn !== generation) return;
      cache.set(itemId, info);
      onLoaded(itemId);
    } catch {
      // The request failed, took too long or the answer isn't JSON. The item keeps its initials.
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
 * @typedef {object} ItemStatsLoaderOptions
 * @property {(url: string, signal: AbortSignal) => Promise<Response>} fetch has to fail when the
 *   signal is aborted, as the browser's fetch does with `{ signal }`
 * @property {number} timeoutMs how long a request may take before it is aborted
 */

/**
 * Asks Wowhead for an item's stats when the item sheet opens. Good answers are kept by address
 * until the page is loaded again, so opening the same item again needs no request. A failed
 * request is tried again the next time.
 * @param {ItemStatsLoaderOptions} options
 * @returns {(itemId: number, variant: ItemVariant) => Promise<string[] | null>} gives the stat
 *   lines from readItemStats, or null when the request failed, took too long or the answer is
 *   odd. Never throws.
 */
export function createItemStatsLoader({ fetch, timeoutMs }) {
  /** @type {Map<string, string[]>} */
  const kept = new Map();
  return async (itemId, variant) => {
    const url = itemStatsUrl(itemId, variant);
    const known = kept.get(url);
    if (known !== undefined) return known;
    try {
      const stats = readItemStats(await fetchAnswer(url, fetch, timeoutMs));
      if (stats !== null) kept.set(url, stats);
      return stats;
    } catch {
      return null;
    }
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

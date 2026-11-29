// The only place that knows Wowhead's addresses and answers (spec §3, §6.10): the item page, the
// item data, the icons and the tooltip script. Wowhead's answers are checked here before the site
// uses them, and their `tooltip` HTML is never read.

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

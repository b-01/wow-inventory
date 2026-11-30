// The settings b01 can change on the Settings page (spec §6.11), and how settings read from
// storage are checked. Storage itself is in storage.js.

/** @typedef {"separate" | "combined"} BagView */

/**
 * @typedef {{ includeGuildGold: boolean, showHidden: boolean, bagView: BagView, wowhead: boolean }}
 *   Settings
 */

/**
 * Guild gold and hidden characters are off until b01 turns them on, bags show one grid per bag,
 * and icons and tooltips come from Wowhead (spec §6.11, §6.5). @type {Readonly<Settings>}
 */
export const DEFAULT_SETTINGS = Object.freeze({
  includeGuildGold: false,
  showHidden: false,
  bagView: "separate",
  wowhead: true,
});

/**
 * Turns whatever was stored into settings the site can use. Each known field is kept when it has
 * a value the site knows, otherwise it gets its default. Unknown fields are dropped. Never
 * throws.
 * @param {unknown} value
 * @returns {Settings}
 */
export function normaliseSettings(value) {
  const object = typeof value === "object" && value !== null && !Array.isArray(value)
    ? /** @type {Record<string, unknown>} */ (value)
    : {};
  return {
    includeGuildGold: booleanOr(object.includeGuildGold, DEFAULT_SETTINGS.includeGuildGold),
    showHidden: booleanOr(object.showHidden, DEFAULT_SETTINGS.showHidden),
    bagView: object.bagView === "combined" ? "combined" : DEFAULT_SETTINGS.bagView,
    wowhead: booleanOr(object.wowhead, DEFAULT_SETTINGS.wowhead),
  };
}

/**
 * @param {unknown} value
 * @param {boolean} fallback
 * @returns {boolean}
 */
function booleanOr(value, fallback) {
  return typeof value === "boolean" ? value : fallback;
}

// The settings b01 can change on the Settings page (spec §6.11), and how settings read from
// storage are checked. Storage itself is in storage.js.

/** @typedef {{ includeGuildGold: boolean, showHidden: boolean }} Settings */

/** Both are off until b01 turns them on (spec §6.11). @type {Readonly<Settings>} */
export const DEFAULT_SETTINGS = Object.freeze({ includeGuildGold: false, showHidden: false });

/**
 * Turns whatever was stored into settings the site can use. Each known field is kept when it is a
 * boolean, otherwise it gets its default. Unknown fields are dropped. Never throws.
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

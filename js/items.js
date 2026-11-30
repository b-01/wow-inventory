// Small helpers about items that several pages share: the name of an item quality, the name of an
// item the file left unnamed, and the initials a tile shows without Wowhead's icon.

const QUALITY_NAMES = [
  "Poor",
  "Common",
  "Uncommon",
  "Rare",
  "Epic",
  "Legendary",
  "Artifact",
  "Heirloom",
];

/**
 * @param {number | undefined} quality 0 Poor … 7 Heirloom
 * @returns {string} e.g. "Uncommon", or "" for a missing or unknown quality
 */
export function qualityName(quality) {
  return quality === undefined ? "" : QUALITY_NAMES[quality] ?? "";
}

/**
 * The name of an item whose link has no name, because the game hadn't loaded the item yet when it
 * wrote the file. Wowhead's name replaces it when known.
 * @param {number} itemId
 * @returns {string} e.g. "Item #2589"
 */
export function fallbackName(itemId) {
  return `Item #${itemId}`;
}

/**
 * The first letter or digit of the first two words that start with one, in upper case.
 * @param {string} name e.g. "Linen Cloth"
 * @returns {string} e.g. "LC", or "" when no word starts with a letter or digit
 */
export function itemInitials(name) {
  return name.split(" ")
    .map((word) => word.match(/^[\p{L}\p{N}]/u)?.[0])
    .filter((initial) => initial !== undefined)
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

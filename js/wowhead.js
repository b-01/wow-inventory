// Addresses on Wowhead's Forever pages (spec §6.10). Phase 7 adds icons, names and tooltips.

/**
 * @param {number} itemId
 * @returns {string} the item's page on Wowhead
 */
export function itemPageUrl(itemId) {
  return `https://www.wowhead.com/forever/item=${itemId}`;
}

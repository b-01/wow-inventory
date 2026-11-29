// Finds where an item is on the account (spec §6.9): which character or guild has it, in which
// place, and how many. The item sheet uses it now; Phase 6 builds search on it.

/** @typedef {import("./types.js").Snapshot} Snapshot */
/** @typedef {import("./types.js").Container} Container */
/** @typedef {import("./types.js").Item} Item */
/** @typedef {import("./settings.js").Settings} Settings */

/** @typedef {{ owner: string, place: string, count: number }} Place */

/**
 * Characters come first, in the snapshot's order, each with Bags, Bank, Equipped and Mail.
 * Guilds follow, with one place per bank tab. Places without the item are left out, and so are
 * hidden characters unless `settings.showHidden` is on, as on the Overview.
 * @param {Snapshot} snapshot
 * @param {Settings} settings
 * @param {number} itemId
 * @returns {{ total: number, places: Place[] }}
 */
export function itemPlaces(snapshot, settings, itemId) {
  /** @type {Place[]} */
  const places = [];
  /**
   * @param {string} owner
   * @param {string} place
   * @param {(Item | null)[]} items
   */
  const add = (owner, place, items) => {
    const count = items.reduce(
      (sum, item) => item !== null && item.itemId === itemId ? sum + item.count : sum,
      0,
    );
    if (count > 0) places.push({ owner, place, count });
  };

  for (const character of snapshot.characters) {
    if (character.hidden && !settings.showHidden) continue;
    add(character.name, "Bags", slotsOf(character.bags));
    add(character.name, "Bank", slotsOf(character.bank ?? []));
    add(character.name, "Equipped", Object.values(character.equipped));
    add(character.name, "Mail", character.mail);
  }
  for (const guild of snapshot.guilds) {
    for (const tab of guild.tabs) {
      add(guild.name, `Guild bank: ${tab.name ?? `Tab ${tab.index}`}`, tab.slots);
    }
  }
  return { total: places.reduce((sum, place) => sum + place.count, 0), places };
}

/**
 * @param {Container[]} containers
 * @returns {(Item | null)[]}
 */
function slotsOf(containers) {
  return containers.flatMap((container) => container.slots);
}

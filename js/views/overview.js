// The Overview page (spec §6.4): the account's gold and one card per character. overviewModel
// works out what to show and needs no page, so Deno can test it.

/** @typedef {import("../types.js").Snapshot} Snapshot */
/** @typedef {import("../types.js").Character} Character */
/** @typedef {import("../types.js").Container} Container */
/** @typedef {import("../settings.js").Settings} Settings */
/** @typedef {import("../router.js").Sort} Sort */

/** @typedef {{ used: number, total: number }} SlotCount */

/**
 * @typedef {object} CharacterRow
 * @property {string} id
 * @property {string} name
 * @property {string} [classToken] e.g. "DRUID", picks the class colour
 * @property {string} description class name and race joined by " · ", "" when both are missing
 * @property {string} [faction]
 * @property {boolean} hidden
 * @property {number} money copper
 * @property {SlotCount} bags
 * @property {SlotCount | null} bank null when the bank was never recorded
 */

/**
 * @typedef {object} OverviewModel
 * @property {number} total copper of the characters shown, plus guild gold if the setting is on
 * @property {boolean} includesGuildGold
 * @property {CharacterRow[]} characters
 * @property {{ id: string, name: string, money: number }[]} guilds in the file's order
 */

/**
 * @param {Snapshot} snapshot
 * @param {Settings} settings
 * @param {Sort} sort "gold" is richest first, ties by name
 * @returns {OverviewModel}
 */
export function overviewModel(snapshot, settings, sort) {
  const characters = snapshot.characters
    .filter((character) => settings.showHidden || !character.hidden)
    .map(toRow)
    .sort((a, b) => {
      const byName = a.name.localeCompare(b.name, "en");
      return sort === "gold" ? b.money - a.money || byName : byName;
    });
  const guilds = snapshot.guilds.map(({ id, name, money }) => ({ id, name, money }));

  let total = characters.reduce((sum, row) => sum + row.money, 0);
  if (settings.includeGuildGold) total += guilds.reduce((sum, guild) => sum + guild.money, 0);

  return { total, includesGuildGold: settings.includeGuildGold, characters, guilds };
}

/**
 * @param {Character} character
 * @returns {CharacterRow}
 */
function toRow(character) {
  /** @type {CharacterRow} */
  const row = {
    id: character.id,
    name: character.name,
    description: [character.className, character.race].filter(Boolean).join(" · "),
    hidden: character.hidden,
    money: character.money,
    bags: countSlots(character.bags),
    bank: character.bank === undefined ? null : countSlots(character.bank),
  };
  if (character.classToken !== undefined) row.classToken = character.classToken;
  if (character.faction !== undefined) row.faction = character.faction;
  return row;
}

/**
 * @param {Container[]} containers
 * @returns {SlotCount}
 */
function countSlots(containers) {
  const slots = containers.flatMap((container) => container.slots);
  return { used: slots.filter((slot) => slot !== null).length, total: slots.length };
}

// A character's page (spec §6.5, §6.7): the bags, the bank and the mail. The functions here work
// out what to show and need no page, so Deno can test them.

/** @typedef {import("../types.js").Snapshot} Snapshot */
/** @typedef {import("../types.js").Container} Container */
/** @typedef {import("../types.js").Item} Item */
/** @typedef {import("../settings.js").BagView} BagView */

/**
 * One header and grid on the page: a bag or bank tab, or all of them in the combined view.
 * @typedef {{ label: string, used: number, total: number, slots: (Item | null)[] }} SlotGroup
 */

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * @param {Container[]} containers
 * @param {BagView} view "separate" gives one group per container, "combined" one for all
 * @param {string} combinedLabel the combined group's header, e.g. "Bags"
 * @returns {SlotGroup[]} no groups when there are no containers
 */
export function slotGroups(containers, view, combinedLabel) {
  if (view === "separate") return containers.map(({ label, slots }) => group(label, slots));
  if (containers.length === 0) return [];
  return [group(combinedLabel, containers.flatMap((container) => container.slots))];
}

/**
 * How long a mail item has left, like the in-game mailbox. Whole days are rounded down.
 * @param {string | undefined} expiresAt ISO 8601
 * @param {Date} now
 * @returns {string} e.g. "29 days left", or "" when the date is missing or can't be read
 */
export function timeLeft(expiresAt, now) {
  const left = new Date(expiresAt ?? "").getTime() - now.getTime();
  if (Number.isNaN(left)) return "";
  if (left <= 0) return "Expired";
  const days = Math.floor(left / DAY_MS);
  if (days === 0) return "Less than a day left";
  return days === 1 ? "1 day left" : `${days} days left`;
}

/**
 * @param {Snapshot} snapshot
 * @param {string | undefined} guildId the character's guildId, e.g. "Guild Name-Realm"
 * @returns {string} the guild's name; without a matching guild, the ID's part before its last
 *   "-"; "" without an ID
 */
export function guildName(snapshot, guildId) {
  if (guildId === undefined) return "";
  const guild = snapshot.guilds.find((known) => known.id === guildId);
  if (guild !== undefined) return guild.name;
  const dash = guildId.lastIndexOf("-");
  return dash === -1 ? guildId : guildId.slice(0, dash);
}

/**
 * @param {string} label
 * @param {(Item | null)[]} slots
 * @returns {SlotGroup}
 */
function group(label, slots) {
  const used = slots.filter((slot) => slot !== null).length;
  return { label, used, total: slots.length, slots };
}

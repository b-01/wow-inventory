// Types of the normalised snapshot (spec §7). This is what the site stores in the browser and
// exports as .json. The file holds no code. Other modules import the types like this:
//   /** @typedef {import("./types.js").Item} Item */
// All money values are whole copper.

/**
 * @typedef {object} Snapshot
 * @property {"fiv-snapshot"} format
 * @property {1} schemaVersion
 * @property {string} importedAt ISO 8601
 * @property {string} [sourceFileModified] ISO 8601, from File.lastModified when available
 * @property {number | string} [syndicatorVersion]
 * @property {Character[]} characters
 * @property {Guild[]} guilds
 */

/**
 * @typedef {object} Character
 * @property {string} id Syndicator's key, e.g. "Name-Realm"
 * @property {string} name
 * @property {string} realm
 * @property {string} [classToken] e.g. "MAGE", used for the class colour
 * @property {string} [className] display name, e.g. "Mage"
 * @property {string} [race] display name, e.g. "Night Elf"
 * @property {string} [faction] "Alliance", "Horde", or whatever the file says
 * @property {string} [guildId] matches a Guild's id
 * @property {boolean} hidden true when Syndicator's details.show.inventory is false
 * @property {number} money
 * @property {Container[]} bags
 * @property {Container[]} [bank] one per bank tab; missing means the bank was never recorded
 * @property {Record<number, Item>} equipped keyed by WoW inventory slot ID 1–19
 * @property {Item[]} mail
 */

/**
 * @typedef {object} Guild
 * @property {string} id
 * @property {string} name
 * @property {string} realm
 * @property {string} [faction]
 * @property {number} money
 * @property {GuildTab[]} tabs
 */

/**
 * @typedef {object} GuildTab
 * @property {number} index
 * @property {string} [name]
 * @property {number} [iconFileId]
 * @property {(Item | null)[]} slots
 */

/**
 * @typedef {object} Container
 * @property {number} id bags: WoW container ID (0 backpack, 1–4 bags, 5 reagent bag, -2 keyring);
 *   bank: tab number (1, 2, …)
 * @property {string} label "Backpack", "Bag 1", "Keyring", "Tab 1", …
 * @property {(Item | null)[]} slots null means an empty slot
 */

/**
 * @typedef {object} Item
 * @property {number} itemId
 * @property {number} count
 * @property {string} name from the item link, else Wowhead, else "Item #<id>"
 * @property {number} [quality] 0 Poor … 7 Heirloom
 * @property {string} [link] the raw WoW item link, kept for later use
 * @property {number} [iconFileId] Syndicator's iconTexture (a game file ID, not an image URL)
 * @property {boolean} [bound]
 * @property {string} [expiresAt] ISO 8601; mail only
 */

export {};

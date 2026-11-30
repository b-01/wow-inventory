// The Equipped tab (spec §6.6): a paper doll like the in-game character frame. paperDollModel
// works out which item goes in which slot and needs no page, so Deno can test it.
// renderPaperDoll draws the doll, and puts every text from the file in with textContent only.

import { element, withClass } from "../dom.js";
import { slotElement } from "./slots.js";

/** @typedef {import("../types.js").Character} Character */
/** @typedef {import("../types.js").Item} Item */

/** @typedef {{ id: number, name: string, item: Item | null }} DollSlot */
/** @typedef {{ left: DollSlot[], right: DollSlot[], bottom: DollSlot[] }} PaperDoll */

/**
 * The 19 slots with their WoW inventory slot IDs, in the order the game's character frame shows
 * them: the left column and the right column top to bottom, then the weapons left to right.
 */
const SLOTS = {
  left: [
    { id: 1, name: "Head" },
    { id: 2, name: "Neck" },
    { id: 3, name: "Shoulder" },
    { id: 15, name: "Back" },
    { id: 5, name: "Chest" },
    { id: 4, name: "Shirt" },
    { id: 19, name: "Tabard" },
    { id: 9, name: "Wrist" },
  ],
  right: [
    { id: 10, name: "Hands" },
    { id: 6, name: "Waist" },
    { id: 7, name: "Legs" },
    { id: 8, name: "Feet" },
    { id: 11, name: "Ring 1" },
    { id: 12, name: "Ring 2" },
    { id: 13, name: "Trinket 1" },
    { id: 14, name: "Trinket 2" },
  ],
  bottom: [
    { id: 16, name: "Main Hand" },
    { id: 17, name: "Off Hand" },
    { id: 18, name: "Ranged" },
  ],
};

/**
 * Puts each worn item in its slot. Every key of `equipped` is one of the 19 slots: both ways in,
 * an import (toEquipped in syndicator.js) and a snapshot file (validateSnapshot in snapshot.js),
 * only allow slot IDs 1–19.
 * @param {Record<number, Item>} equipped keyed by WoW inventory slot ID
 * @returns {PaperDoll}
 */
export function paperDollModel(equipped) {
  /** @param {{ id: number, name: string }[]} slots */
  const fill = (slots) => slots.map(({ id, name }) => ({ id, name, item: equipped[id] ?? null }));
  return { left: fill(SLOTS.left), right: fill(SLOTS.right), bottom: fill(SLOTS.bottom) };
}

/**
 * The doll: the left column, the character in the centre, the right column, then the weapons.
 * The Tab key goes through the slots in that order.
 * @param {Character} character
 * @param {string} guild the guild's name from guildName, or ""
 * @param {(item: Item) => void} onOpen
 * @returns {HTMLDivElement} `<div id="paper-doll">`
 */
export function renderPaperDoll(character, guild, onOpen) {
  const model = paperDollModel(character.equipped);
  const doll = element("div");
  doll.id = "paper-doll";
  doll.append(
    slotList("doll-left", model.left, onOpen),
    centre(character, guild),
    slotList("doll-right", model.right, onOpen),
    slotList("doll-bottom", model.bottom, onOpen),
  );
  return doll;
}

/**
 * @param {string} className
 * @param {DollSlot[]} slots
 * @param {(item: Item) => void} onOpen
 * @returns {HTMLUListElement}
 */
function slotList(className, slots, onOpen) {
  const list = withClass(element("ul"), className);
  list.append(...slots.map((slot) => {
    const entry = withClass(element("li"), "equip-slot");
    entry.dataset.slot = String(slot.id);
    entry.append(slotTile(slot, onOpen));
    return entry;
  }));
  return list;
}

/**
 * A worn item is the usual tile, with the slot's name in front of its label. An empty slot shows
 * the slot's name, as the game's empty slots show a picture of what goes there.
 * @param {DollSlot} slot
 * @param {(item: Item) => void} onOpen
 * @returns {HTMLElement}
 */
function slotTile({ name, item }, onOpen) {
  if (item === null) {
    const placeholder = element("span", name);
    placeholder.className = "slot placeholder";
    placeholder.setAttribute("role", "img");
    placeholder.setAttribute("aria-label", `${name}: empty`);
    return placeholder;
  }
  const tile = slotElement(item, onOpen);
  tile.setAttribute("aria-label", `${name}: ${item.count}× ${item.name}`);
  return tile;
}

/**
 * The name in its class colour, then the race, the class and the guild, one per line. A line
 * whose value is missing is left out.
 * @param {Character} character
 * @param {string} guild
 * @returns {HTMLDivElement}
 */
function centre(character, guild) {
  const box = withClass(element("div"), "doll-centre");
  const name = withClass(element("p", character.name), "doll-name");
  if (character.classToken !== undefined) name.dataset.class = character.classToken;
  box.append(name);
  /** @type {[string | undefined, string][]} */
  const lines = [
    [character.race, "doll-race"],
    [character.className, "doll-class"],
    [guild, "doll-guild"],
  ];
  for (const [text, className] of lines) {
    if (text !== undefined && text !== "") box.append(withClass(element("p", text), className));
  }
  return box;
}

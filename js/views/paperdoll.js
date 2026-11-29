// The Equipped tab (spec §6.6): a paper doll like the in-game character frame. paperDollModel
// works out which item goes in which slot and needs no page, so Deno can test it.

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
 * Puts each worn item in its slot. Keys of `equipped` that aren't one of the 19 slots are left
 * out; only a hand-edited snapshot can have them.
 * @param {Record<number, Item>} equipped keyed by WoW inventory slot ID
 * @returns {PaperDoll}
 */
export function paperDollModel(equipped) {
  /** @param {{ id: number, name: string }[]} slots */
  const fill = (slots) => slots.map(({ id, name }) => ({ id, name, item: equipped[id] ?? null }));
  return { left: fill(SLOTS.left), right: fill(SLOTS.right), bottom: fill(SLOTS.bottom) };
}

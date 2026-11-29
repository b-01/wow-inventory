import { assertEquals } from "@std/assert";
import { paperDollModel } from "../../js/views/paperdoll.js";

/** @typedef {import("../../js/types.js").Item} Item */

/**
 * @param {number} itemId
 * @returns {Item}
 */
const item = (itemId) => ({ itemId, count: 1, name: `Item ${itemId}` });

Deno.test("paperDollModel puts each item in its slot", () => {
  const head = item(1);
  const back = item(15);
  const ring2 = item(12);
  const ranged = item(18);
  const doll = paperDollModel({ 1: head, 15: back, 12: ring2, 18: ranged });

  assertEquals(doll.left.map((s) => s.id), [1, 2, 3, 15, 5, 4, 19, 9]);
  assertEquals(doll.right.map((s) => s.id), [10, 6, 7, 8, 11, 12, 13, 14]);
  assertEquals(doll.bottom.map((s) => s.id), [16, 17, 18]);
  assertEquals(doll.left[0], { id: 1, name: "Head", item: head });
  assertEquals(doll.left[3].item, back);
  assertEquals(doll.right[5].item, ring2);
  assertEquals(doll.bottom[2], { id: 18, name: "Ranged", item: ranged });

  const filled = [doll.left[0], doll.left[3], doll.right[5], doll.bottom[2]];
  const others = [...doll.left, ...doll.right, ...doll.bottom].filter((s) => !filled.includes(s));
  assertEquals(others.length, 15);
  assertEquals(others.map((s) => s.item), Array(15).fill(null));
});

Deno.test("paperDollModel names all 19 slots", () => {
  const doll = paperDollModel({});
  assertEquals([...doll.left, ...doll.right, ...doll.bottom].map((s) => s.name), [
    "Head",
    "Neck",
    "Shoulder",
    "Back",
    "Chest",
    "Shirt",
    "Tabard",
    "Wrist",
    "Hands",
    "Waist",
    "Legs",
    "Feet",
    "Ring 1",
    "Ring 2",
    "Trinket 1",
    "Trinket 2",
    "Main Hand",
    "Off Hand",
    "Ranged",
  ]);
});

Deno.test("paperDollModel leaves out unknown slots", () => {
  const doll = paperDollModel({ 0: item(100), 25: item(125) });
  const slots = [...doll.left, ...doll.right, ...doll.bottom];
  assertEquals(slots.length, 19);
  assertEquals(slots.map((s) => s.item), Array(19).fill(null));
});

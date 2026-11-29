import { assertEquals } from "@std/assert";
import { fallbackName, itemInitials, qualityName } from "../../js/items.js";

Deno.test("qualityName names every quality", () => {
  /** @type {[number | undefined, string][]} */
  const cases = [
    [0, "Poor"],
    [1, "Common"],
    [2, "Uncommon"],
    [3, "Rare"],
    [4, "Epic"],
    [5, "Legendary"],
    [6, "Artifact"],
    [7, "Heirloom"],
    [9, ""],
    [-1, ""],
    [1.5, ""],
    [undefined, ""],
  ];
  for (const [quality, name] of cases) assertEquals(qualityName(quality), name, String(quality));
});

Deno.test("itemInitials takes the first letter of the first two words", () => {
  /** @type {[string, string][]} */
  const cases = [
    ["Linen Cloth", "LC"],
    ["Hearthstone", "H"],
    ["Tracker's Tunic of the Beast", "TT"],
    ["Item #6948", "I"],
    ["", ""],
    ["élan vital", "ÉV"],
    ["  Heavy   Leather  ", "HL"],
    ["[<i>x</i>]", ""],
    ["2 Handed Axe", "2H"],
    ["Item #6948 Box", "IB"],
  ];
  for (const [name, initials] of cases) assertEquals(itemInitials(name), initials, name);
});

Deno.test("fallbackName names an item the file left unnamed", () => {
  assertEquals(fallbackName(2589), "Item #2589");
});

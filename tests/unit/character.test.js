import { assertEquals } from "@std/assert";
import { guildName, slotGroups, timeLeft } from "../../js/views/character.js";

/** @typedef {import("../../js/types.js").Snapshot} Snapshot */
/** @typedef {import("../../js/types.js").Item} Item */

/** @type {Item} */
const A = { itemId: 1, count: 1, name: "A" };
/** @type {Item} */
const B = { itemId: 2, count: 5, name: "B" };
/** @type {Item} */
const C = { itemId: 3, count: 1, name: "C" };

const CONTAINERS = [
  { id: 0, label: "Backpack", slots: [A, null] },
  { id: 1, label: "Bag 1", slots: [null, B, C] },
];

Deno.test("slotGroups keeps each container", () => {
  assertEquals(slotGroups(CONTAINERS, "separate", "Bags"), [
    { label: "Backpack", used: 1, total: 2, slots: [A, null] },
    { label: "Bag 1", used: 2, total: 3, slots: [null, B, C] },
  ]);
});

Deno.test("slotGroups combines every slot in order", () => {
  assertEquals(slotGroups(CONTAINERS, "combined", "Bags"), [
    { label: "Bags", used: 3, total: 5, slots: [A, null, null, B, C] },
  ]);
});

Deno.test("slotGroups gives no groups for no containers", () => {
  assertEquals(slotGroups([], "separate", "Bags"), []);
  assertEquals(slotGroups([], "combined", "Bags"), []);
});

Deno.test("timeLeft counts whole days until the mail expires", () => {
  const now = new Date("2026-11-29T10:00:00Z");
  /** @type {[string | undefined, string][]} */
  const cases = [
    ["2026-12-28T23:37:41Z", "29 days left"],
    ["2026-12-01T09:59:59Z", "1 day left"],
    ["2026-11-30T10:00:00Z", "1 day left"],
    ["2026-11-29T22:00:00Z", "Less than a day left"],
    ["2026-11-29T10:00:00Z", "Expired"],
    ["2026-11-29T09:00:00Z", "Expired"],
    [undefined, ""],
    ["x", ""],
  ];
  for (const [expiresAt, text] of cases) {
    assertEquals(timeLeft(expiresAt, now), text, String(expiresAt));
  }
});

/** @type {Snapshot} */
const SNAPSHOT = {
  format: "fiv-snapshot",
  schemaVersion: 1,
  importedAt: "2026-11-29T10:00:00.000Z",
  characters: [],
  guilds: [{ id: "Found Guild-R", name: "Found Guild", realm: "R", money: 0, tabs: [] }],
};

Deno.test("guildName finds the guild or falls back to its ID", () => {
  assertEquals(guildName(SNAPSHOT, "Found Guild-R"), "Found Guild");
  assertEquals(guildName(SNAPSHOT, "Lost Guild-R"), "Lost Guild");
  assertEquals(guildName(SNAPSHOT, "Lost"), "Lost");
  assertEquals(guildName(SNAPSHOT, undefined), "");
});

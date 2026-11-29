// These tests use Deno's real localStorage. It lasts between runs and is shared by every test
// file, so each test clears it before and after.

import { assertEquals, assertStrictEquals } from "@std/assert";
import {
  clearItemCache,
  deleteAllData,
  ITEM_CACHE_KEY,
  loadSettings,
  loadSnapshot,
  openStorage,
  saveSettings,
  saveSnapshot,
  SETTINGS_KEY,
  SNAPSHOT_KEY,
} from "../../js/storage.js";
import { DEFAULT_SETTINGS } from "../../js/settings.js";

/** @typedef {import("../../js/types.js").Snapshot} Snapshot */

/** @type {Snapshot} */
const SNAPSHOT = {
  format: "fiv-snapshot",
  schemaVersion: 1,
  importedAt: "2026-11-29T10:00:00.000Z",
  characters: [{
    id: "A-R",
    name: "A",
    realm: "R",
    hidden: false,
    money: 0,
    bags: [],
    equipped: {},
    mail: [],
  }],
  guilds: [],
};

/**
 * Registers a test that runs with an empty localStorage and leaves it empty.
 * @param {string} name
 * @param {() => void} fn
 */
function storageTest(name, fn) {
  Deno.test(name, () => {
    localStorage.clear();
    try {
      fn();
    } finally {
      localStorage.clear();
    }
  });
}

storageTest("saves and loads a snapshot", () => {
  assertEquals(saveSnapshot(localStorage, SNAPSHOT), { ok: true });
  assertEquals(loadSnapshot(localStorage), { status: "ok", snapshot: SNAPSHOT });
});

storageTest("loading with nothing saved is empty", () => {
  assertEquals(loadSnapshot(localStorage), { status: "empty" });
});

storageTest("loading data from another version or broken JSON is unreadable", () => {
  localStorage.setItem(SNAPSHOT_KEY, '{"format":"fiv-snapshot","schemaVersion":99}');
  assertEquals(loadSnapshot(localStorage), { status: "unreadable" });
  localStorage.setItem(SNAPSHOT_KEY, "not json");
  assertEquals(loadSnapshot(localStorage), { status: "unreadable" });
});

storageTest("saving into full storage says full, and clearing the item cache makes room", () => {
  // Deno's limit is about 10,485,760 characters, key plus value.
  localStorage.setItem(ITEM_CACHE_KEY, "x".repeat(10_485_700));
  assertEquals(saveSnapshot(localStorage, SNAPSHOT), { ok: false, reason: "full" });
  clearItemCache(localStorage);
  assertEquals(saveSnapshot(localStorage, SNAPSHOT), { ok: true });
});

storageTest("without storage nothing throws", () => {
  assertEquals(saveSnapshot(null, SNAPSHOT), { ok: false, reason: "unavailable" });
  assertEquals(loadSnapshot(null), { status: "empty" });
  clearItemCache(null);
  deleteAllData(null);
});

storageTest("deleteAllData removes the snapshot and the item cache but keeps settings", () => {
  localStorage.setItem(SNAPSHOT_KEY, "{}");
  localStorage.setItem(ITEM_CACHE_KEY, "{}");
  localStorage.setItem("fiv.settings.v1", "{}");
  deleteAllData(localStorage);
  assertEquals(Object.keys(localStorage), ["fiv.settings.v1"]);
});

storageTest("openStorage returns the localStorage", () => {
  assertStrictEquals(openStorage(), localStorage);
});

storageTest("settings are saved and loaded", () => {
  /** @type {import("../../js/settings.js").Settings} */
  const settings = { includeGuildGold: true, showHidden: true, bagView: "combined" };
  assertEquals(saveSettings(localStorage, settings), { ok: true });
  assertEquals(loadSettings(localStorage), settings);
});

storageTest("settings saved by Phase 3 load with the default bag view", () => {
  localStorage.setItem("fiv.settings.v1", '{"includeGuildGold":true,"showHidden":false}');
  assertEquals(loadSettings(localStorage), {
    includeGuildGold: true,
    showHidden: false,
    bagView: "separate",
  });
});

storageTest("loading settings that are missing or broken gives the defaults", () => {
  assertEquals(loadSettings(localStorage), DEFAULT_SETTINGS);
  localStorage.setItem(SETTINGS_KEY, "not json");
  assertEquals(loadSettings(localStorage), DEFAULT_SETTINGS);
  localStorage.setItem(SETTINGS_KEY, '{"showHidden":"yes"}');
  assertEquals(loadSettings(localStorage), DEFAULT_SETTINGS);
});

storageTest("settings without storage", () => {
  assertEquals(loadSettings(null), DEFAULT_SETTINGS);
  assertEquals(saveSettings(null, DEFAULT_SETTINGS), { ok: false, reason: "unavailable" });
});

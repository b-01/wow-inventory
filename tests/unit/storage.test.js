// These tests use Deno's real localStorage. It lasts between runs and is shared by every test
// file, so each test clears it before and after.

import { assertEquals, assertStrictEquals } from "@std/assert";
import {
  askToKeepData,
  clearItemCache,
  deleteAllData,
  ITEM_CACHE_KEY,
  loadItemCache,
  loadSettings,
  loadSnapshot,
  openStorage,
  saveItemCache,
  saveSettings,
  saveSnapshot,
  SETTINGS_KEY,
  SNAPSHOT_KEY,
} from "../../js/storage.js";
import { DEFAULT_SETTINGS } from "../../js/settings.js";

/** @typedef {import("../../js/types.js").Snapshot} Snapshot */
/** @typedef {import("../../js/wowhead.js").ItemInfo} ItemInfo */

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
  const settings = {
    includeGuildGold: true,
    showHidden: true,
    bagView: "combined",
    wowhead: false,
  };
  assertEquals(saveSettings(localStorage, settings), { ok: true });
  assertEquals(loadSettings(localStorage), settings);
});

storageTest("settings saved by Phase 3 load with the default bag view and Wowhead on", () => {
  localStorage.setItem("fiv.settings.v1", '{"includeGuildGold":true,"showHidden":false}');
  assertEquals(loadSettings(localStorage), {
    includeGuildGold: true,
    showHidden: false,
    bagView: "separate",
    wowhead: true,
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

const DAY_MS = 24 * 60 * 60 * 1000;
const LINEN = { name: "Linen Cloth", quality: 1, icon: "inv_fabric_linen_01", fetchedAt: 1000 };

storageTest("the item cache is saved and loaded", () => {
  /** @type {Map<number, ItemInfo>} */
  const cache = new Map([[2589, LINEN]]);
  assertEquals(saveItemCache(localStorage, cache), { ok: true });
  assertEquals(
    localStorage.getItem(ITEM_CACHE_KEY),
    '{"2589":{"name":"Linen Cloth","quality":1,"icon":"inv_fabric_linen_01","fetchedAt":1000}}',
  );
  assertEquals(loadItemCache(localStorage, 1000), cache);
});

storageTest("old, broken and odd cache entries are dropped", () => {
  const now = 100 * DAY_MS;
  const good = { ...LINEN, fetchedAt: now - 30 * DAY_MS + 1 };
  // A "__proto__" key written with JSON.stringify would set the object's prototype instead, so
  // the stored text is written by hand.
  const goodText = JSON.stringify(good);
  localStorage.setItem(
    ITEM_CACHE_KEY,
    `{"1":${goodText},` +
      `"2":${JSON.stringify({ ...LINEN, fetchedAt: now - 30 * DAY_MS - 1 })},` +
      `"3":${JSON.stringify({ ...good, quality: 9 })},` +
      `"4":${JSON.stringify({ ...good, icon: "a/b" })},` +
      `"abc":${goodText},"05":${goodText},"__proto__":${goodText}}`,
  );
  assertEquals(loadItemCache(localStorage, now), new Map([[1, good]]));
});

storageTest("a cache entry from the future is dropped", () => {
  const now = 100 * DAY_MS;
  localStorage.setItem(ITEM_CACHE_KEY, JSON.stringify({ 1: { ...LINEN, fetchedAt: now + 1 } }));
  assertEquals(loadItemCache(localStorage, now), new Map());
});

storageTest("extra keys in a cache entry are dropped", () => {
  localStorage.setItem(ITEM_CACHE_KEY, JSON.stringify({ 2589: { ...LINEN, tooltip: "<b>x</b>" } }));
  const loaded = loadItemCache(localStorage, LINEN.fetchedAt);
  assertEquals(loaded, new Map([[2589, LINEN]]));
  saveItemCache(localStorage, loaded);
  assertEquals(localStorage.getItem(ITEM_CACHE_KEY)?.includes("tooltip"), false);
});

storageTest("a cache that can't be read is empty", () => {
  localStorage.setItem(ITEM_CACHE_KEY, "{");
  assertEquals(loadItemCache(localStorage, 0), new Map());
  localStorage.setItem(ITEM_CACHE_KEY, "[1]");
  assertEquals(loadItemCache(localStorage, 0), new Map());
  assertEquals(loadItemCache(null, 0), new Map());
});

storageTest("saveItemCache says when storage is full", () => {
  // Deno's limit is about 10,485,760 characters, key plus value.
  localStorage.setItem("other", "x".repeat(10_485_700));
  assertEquals(saveItemCache(localStorage, new Map([[2589, LINEN]])), {
    ok: false,
    reason: "full",
  });
  assertEquals(saveItemCache(null, new Map()), { ok: false, reason: "unavailable" });
});

/**
 * A stand-in for navigator.storage that answers with the given values and records the calls.
 * @param {boolean} persisted
 * @param {boolean} persist
 */
function storageManager(persisted, persist) {
  /** @type {string[]} */
  const calls = [];
  return {
    calls,
    persisted: () => {
      calls.push("persisted");
      return Promise.resolve(persisted);
    },
    persist: () => {
      calls.push("persist");
      return Promise.resolve(persist);
    },
  };
}

Deno.test("askToKeepData asks only when the data isn't kept yet", async () => {
  const notKept = storageManager(false, true);
  assertEquals(await askToKeepData(notKept), true);
  assertEquals(notKept.calls, ["persisted", "persist"]);

  const kept = storageManager(true, false);
  assertEquals(await askToKeepData(kept), true);
  assertEquals(kept.calls, ["persisted"]);
});

Deno.test("askToKeepData never throws", async () => {
  assertEquals(await askToKeepData(undefined), false);
  assertEquals(await askToKeepData({}), false);
  assertEquals(
    await askToKeepData({
      persisted: () => Promise.resolve(false),
      persist: () => Promise.reject(new Error("no")),
    }),
    false,
  );
  assertEquals(
    await askToKeepData({
      persisted: () => {
        throw new Error("no");
      },
      persist: () => Promise.resolve(true),
    }),
    false,
  );
});

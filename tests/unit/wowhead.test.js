import { assertEquals } from "@std/assert";
import {
  createItemInfoLoader,
  createItemStatsLoader,
  iconUrl,
  isItemInfo,
  itemDataUrl,
  itemPageUrl,
  itemStatsUrl,
  itemVariantParams,
  readItemInfo,
  readItemStats,
  TOOLTIP_SCRIPT_URL,
  withWowheadNames,
} from "../../js/wowhead.js";

/**
 * A real answer Wowhead gave, saved in tests/fixtures/wowhead/.
 * @param {string} name e.g. "2589"
 * @returns {Promise<Record<string, unknown>>}
 */
async function savedAnswer(name) {
  return JSON.parse(await Deno.readTextFile(`tests/fixtures/wowhead/${name}.json`));
}

Deno.test("itemPageUrl points to the Forever item page (spec §6.10)", () => {
  assertEquals(itemPageUrl(6948), "https://www.wowhead.com/forever/item=6948");
});

Deno.test("itemDataUrl and iconUrl build Wowhead's addresses", () => {
  assertEquals(
    itemDataUrl(2589),
    "https://nether.wowhead.com/tooltip/item/2589?dataEnv=16&locale=0",
  );
  assertEquals(
    iconUrl("inv_fabric_linen_01", "medium"),
    "https://wow.zamimg.com/images/wow/icons/medium/inv_fabric_linen_01.jpg",
  );
  assertEquals(TOOLTIP_SCRIPT_URL, "https://wow.zamimg.com/js/tooltips.js");
});

Deno.test("readItemInfo reads Wowhead's answer", async () => {
  const info = readItemInfo(await savedAnswer("2589"), 5);
  assertEquals(info, {
    name: "Linen Cloth",
    quality: 1,
    icon: "inv_fabric_linen_01",
    fetchedAt: 5,
  });
  assertEquals(info !== null && "tooltip" in info, false);
});

Deno.test("readItemInfo turns away odd answers", async () => {
  const good = await savedAnswer("2589");
  /** @type {unknown[]} */
  const odd = [
    await savedAnswer("unknown"),
    null,
    "text",
    [],
    { ...good, icon: "../x" },
    { ...good, icon: "a/b" },
    { ...good, icon: "" },
    { ...good, icon: 5 },
    { ...good, quality: 9 },
    { ...good, quality: 1.5 },
    { ...good, name: "" },
    { quality: good.quality, icon: good.icon },
  ];
  for (const answer of odd) assertEquals(readItemInfo(answer, 5), null, JSON.stringify(answer));
});

Deno.test("isItemInfo checks cache entries", () => {
  const entry = { name: "A", quality: 0, icon: "a_b-1", fetchedAt: 0 };
  assertEquals(isItemInfo(entry), true);
  assertEquals(isItemInfo({ ...entry, fetchedAt: -1 }), false);
  assertEquals(isItemInfo({ ...entry, fetchedAt: "1" }), false);
  assertEquals(isItemInfo({ name: "A", quality: 0, icon: "a_b-1" }), false);
});

/**
 * A stand-in for fetch that records each address and lets the test decide when each answer
 * arrives. The answers are real Response objects. Like the real fetch, it fails when its signal
 * is aborted.
 */
function fakeFetch() {
  /** @type {string[]} */
  const asked = [];
  /** @type {Map<string, PromiseWithResolvers<Response>>} */
  const pending = new Map();
  /**
   * @param {string} url
   * @param {AbortSignal} signal
   */
  const fetch = (url, signal) => {
    asked.push(url);
    /** @type {PromiseWithResolvers<Response>} */
    const answer = Promise.withResolvers();
    signal.addEventListener("abort", () => answer.reject(signal.reason));
    pending.set(url, answer);
    return answer.promise;
  };
  /**
   * @param {number} itemId
   * @param {string} name a file in tests/fixtures/wowhead/, without ".json"
   * @param {number} [status]
   */
  const answer = async (itemId, name, status = 200) => {
    const text = await Deno.readTextFile(`tests/fixtures/wowhead/${name}.json`);
    pending.get(itemDataUrl(itemId))?.resolve(new Response(text, { status }));
  };
  /** @param {number} itemId @param {Response | Error} result */
  const settle = (itemId, result) => {
    const promise = pending.get(itemDataUrl(itemId));
    if (result instanceof Error) promise?.reject(result);
    else promise?.resolve(result);
  };
  return { fetch, asked, answer, settle };
}

/** Lets every answer given so far reach the loader. */
function answersArrive() {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

/**
 * @param {ReturnType<typeof fakeFetch>} fake
 * @param {Map<number, import("../../js/wowhead.js").ItemInfo>} [cache]
 * @param {number} [timeoutMs] longer than any test waits, unless the test is about it
 */
function loaderFor(fake, cache = new Map(), timeoutMs = 1000) {
  /** @type {number[]} */
  const loaded = [];
  let idle = 0;
  const loader = createItemInfoLoader({
    cache,
    fetch: fake.fetch,
    timeoutMs,
    now: () => 42,
    onLoaded: (itemId) => loaded.push(itemId),
    onIdle: () => idle += 1,
  });
  return { loader, cache, loaded, idleCount: () => idle };
}

/** @param {number[]} itemIds */
const urls = (itemIds) => itemIds.map(itemDataUrl);

Deno.test("the loader fetches each item once, at most 6 at a time", async () => {
  const fake = fakeFetch();
  const { loader } = loaderFor(fake);
  loader.request([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  loader.request([1, 2, 3]);
  assertEquals(fake.asked, urls([1, 2, 3, 4, 5, 6]));
  await fake.answer(1, "2589");
  await answersArrive();
  assertEquals(fake.asked, urls([1, 2, 3, 4, 5, 6, 7]));
  for (const itemId of [2, 3, 4, 5, 6, 7, 8, 9, 10]) {
    await fake.answer(itemId, "2589");
    await answersArrive();
  }
  assertEquals(fake.asked, urls([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]));
});

Deno.test("the loader skips cached items", () => {
  const fake = fakeFetch();
  const entry = { name: "Linen Cloth", quality: 1, icon: "inv_fabric_linen_01", fetchedAt: 1 };
  const { loader } = loaderFor(fake, new Map([[2589, entry]]));
  loader.request([2589]);
  assertEquals(fake.asked, []);
  assertEquals(loader.info(2589), entry);
});

Deno.test("the loader keeps good answers", async () => {
  const fake = fakeFetch();
  const { loader, cache, loaded, idleCount } = loaderFor(fake);
  loader.request([2589]);
  await fake.answer(2589, "2589");
  await answersArrive();
  assertEquals(
    cache,
    new Map([[2589, {
      name: "Linen Cloth",
      quality: 1,
      icon: "inv_fabric_linen_01",
      fetchedAt: 42,
    }]]),
  );
  assertEquals(loaded, [2589]);
  assertEquals(idleCount(), 1);
});

Deno.test("the loader doesn't retry unknown items or failed requests", async () => {
  const fake = fakeFetch();
  const { loader, cache, loaded, idleCount } = loaderFor(fake);
  loader.request([1, 2, 3]);
  await fake.answer(1, "unknown", 404);
  fake.settle(2, new TypeError("Failed to fetch"));
  fake.settle(3, new Response("nope"));
  await answersArrive();
  assertEquals(cache.size, 0);
  assertEquals(loaded, []);
  assertEquals(idleCount(), 1);
  loader.request([1, 2, 3]);
  assertEquals(fake.asked, urls([1, 2, 3]));
});

Deno.test("clear forgets cached and failed items", async () => {
  const fake = fakeFetch();
  const { loader, cache } = loaderFor(fake);
  loader.request([1, 2589]);
  await fake.answer(1, "unknown", 404);
  await fake.answer(2589, "2589");
  await answersArrive();
  loader.clear();
  assertEquals(cache.size, 0);
  loader.request([1, 2589]);
  assertEquals(fake.asked, urls([1, 2589, 1, 2589]));
});

Deno.test("clear drops waiting items and answers that arrive after it", async () => {
  const fake = fakeFetch();
  const { loader, cache, loaded } = loaderFor(fake);
  loader.request([1, 2, 3, 4, 5, 6, 7]);
  loader.clear();
  for (const itemId of [1, 2, 3, 4, 5, 6]) await fake.answer(itemId, "2589");
  await answersArrive();
  assertEquals(cache.size, 0);
  assertEquals(loaded, []);
  assertEquals(fake.asked, urls([1, 2, 3, 4, 5, 6]));
});

Deno.test("the loader asks for the newest request first", async () => {
  const fake = fakeFetch();
  const { loader } = loaderFor(fake);
  loader.request([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assertEquals(fake.asked, urls([1, 2, 3, 4, 5, 6]));
  // 9 was waiting and goes first, 11 is new, and 2 is under way already.
  loader.request([9, 11, 2]);
  assertEquals(fake.asked, urls([1, 2, 3, 4, 5, 6]));

  /** @param {number} itemId */
  const answer = async (itemId) => {
    await fake.answer(itemId, "2589");
    await answersArrive();
  };
  await answer(1);
  assertEquals(fake.asked.at(-1), itemDataUrl(9));
  await answer(2);
  assertEquals(fake.asked.at(-1), itemDataUrl(11));
  await answer(3);
  assertEquals(fake.asked.at(-1), itemDataUrl(7));
  for (const itemId of [4, 5, 6, 9, 11, 7, 8, 10]) await answer(itemId);
  assertEquals(fake.asked, urls([1, 2, 3, 4, 5, 6, 9, 11, 7, 8, 10]));
});

Deno.test("a request that takes too long fails and frees its slot", async () => {
  const fake = fakeFetch();
  const { loader, cache, loaded } = loaderFor(fake, new Map(), 20);
  loader.request([1, 2, 3, 4, 5, 6, 7]);
  await new Promise((resolve) => setTimeout(resolve, 60));
  assertEquals(fake.asked, urls([1, 2, 3, 4, 5, 6, 7]));
  assertEquals(cache.size, 0);
  loader.request([1]);
  assertEquals(fake.asked.length, 7);

  await fake.answer(1, "2589");
  await answersArrive();
  assertEquals(cache.size, 0);
  assertEquals(loaded, []);
  // Answered, so no request and no timer is left when the test ends.
  for (const itemId of [2, 3, 4, 5, 6, 7]) await fake.answer(itemId, "2589");
  await answersArrive();
});

Deno.test("withWowheadNames fills in what the file doesn't have", () => {
  /** @type {import("../../js/types.js").Snapshot} */
  const snapshot = {
    format: "fiv-snapshot",
    schemaVersion: 1,
    importedAt: "2026-11-29T10:00:00.000Z",
    characters: [{
      id: "A-R",
      name: "A",
      realm: "R",
      hidden: false,
      money: 0,
      bags: [{
        id: 0,
        label: "Backpack",
        slots: [
          { itemId: 2589, count: 1, name: "Item #2589" },
          { itemId: 6948, count: 1, name: "Hearthstone", quality: 1 },
          null,
        ],
      }],
      equipped: {},
      mail: [{ itemId: 7, count: 1, name: "Item #7" }],
    }],
    guilds: [],
  };
  const before = structuredClone(snapshot);
  /** @type {Map<number, import("../../js/wowhead.js").ItemInfo>} */
  const info = new Map([
    [2589, { name: "Linen Cloth", quality: 1, icon: "inv_fabric_linen_01", fetchedAt: 0 }],
    [6948, { name: "Other", quality: 4, icon: "inv_misc_rune_01", fetchedAt: 0 }],
  ]);
  const named = withWowheadNames(snapshot, (itemId) => info.get(itemId));
  const [character] = named.characters;
  assertEquals(character.bags[0].slots, [
    { itemId: 2589, count: 1, name: "Linen Cloth", quality: 1 },
    { itemId: 6948, count: 1, name: "Hearthstone", quality: 1 },
    null,
  ]);
  assertEquals(character.mail, [{ itemId: 7, count: 1, name: "Item #7" }]);
  assertEquals(snapshot, before);
});

Deno.test("withWowheadNames covers the bank, equipped items and guild tabs", () => {
  const unnamed = { itemId: 2589, count: 1, name: "Item #2589" };
  const linen = { itemId: 2589, count: 1, name: "Linen Cloth", quality: 1 };
  /** @type {import("../../js/types.js").Snapshot} */
  const snapshot = {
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
      bank: [{ id: 1, label: "Tab 1", slots: [unnamed] }],
      equipped: { 1: unnamed },
      mail: [],
    }],
    guilds: [{
      id: "G-R",
      name: "G",
      realm: "R",
      money: 0,
      tabs: [{ index: 1, slots: [unnamed] }],
    }],
  };
  const info = { name: "Linen Cloth", quality: 1, icon: "inv_fabric_linen_01", fetchedAt: 0 };
  const named = withWowheadNames(snapshot, () => info);
  assertEquals(named.characters[0].bank?.[0].slots, [linen]);
  assertEquals(named.characters[0].equipped, { 1: linen });
  assertEquals(named.guilds[0].tabs[0].slots, [linen]);
});

Deno.test("itemVariantParams gives Wowhead the bonus IDs and the enchant", () => {
  assertEquals(itemVariantParams({ bonusIds: [] }), "");
  assertEquals(itemVariantParams({ bonusIds: [12752] }), "bonus=12752");
  assertEquals(itemVariantParams({ enchantId: 8487, bonusIds: [] }), "ench=8487");
  assertEquals(itemVariantParams({ enchantId: 963, bonusIds: [10, 20] }), "bonus=10:20&ench=963");
});

Deno.test("itemStatsUrl adds the bonus IDs and the enchant to the item data address", () => {
  assertEquals(itemStatsUrl(2589, { bonusIds: [] }), itemDataUrl(2589));
  assertEquals(
    itemStatsUrl(15172, { bonusIds: [12752] }),
    "https://nether.wowhead.com/tooltip/item/15172?dataEnv=16&locale=0&bonus=12752",
  );
  assertEquals(
    itemStatsUrl(5739, { enchantId: 8487, bonusIds: [] }),
    "https://nether.wowhead.com/tooltip/item/5739?dataEnv=16&locale=0&ench=8487",
  );
  assertEquals(
    itemStatsUrl(1, { enchantId: 963, bonusIds: [10, 20] }),
    "https://nether.wowhead.com/tooltip/item/1?dataEnv=16&locale=0&bonus=10:20&ench=963",
  );
});

Deno.test("readItemStats reads armor and stats", async () => {
  assertEquals(readItemStats(await savedAnswer("252455")), [
    "84 Armor",
    "+12 Strength",
    "+13 Stamina",
  ]);
});

Deno.test("readItemStats reads a weapon's damage and speed", async () => {
  assertEquals(readItemStats(await savedAnswer("7723")), [
    "105 - 159 Damage",
    "Speed 3.40",
    "(38.82 damage per second)",
    "+8 Strength",
    "+14 Stamina",
    "+16 Intellect",
  ]);
});

Deno.test("readItemStats reads the stats of a random suffix and an enchant", async () => {
  assertEquals(readItemStats(await savedAnswer("15172-bonus-12752")), [
    "55 Armor",
    "+4 Strength",
    "+5 Agility",
    "+8 Stamina",
  ]);
  assertEquals(readItemStats(await savedAnswer("5739-ench-8487")), [
    "106 Armor",
    "+7 Strength",
    "+8 Agility",
    "+8 Stamina",
    "Stamina +4 and Armor +32",
  ]);
});

Deno.test("readItemStats reads green bonuses and Equip lines", async () => {
  assertEquals(readItemStats(await savedAnswer("276899")), [
    "+8 Stamina",
    "+50 Armor",
    "Restores +9 health per 5 sec.",
  ]);
  assertEquals(readItemStats(await savedAnswer("11287")), [
    "12 - 22 Arcane Damage",
    "Speed 1.50",
    "(11.33 damage per second)",
    "Equip: Increases damage and healing done by magical spells and effects by up to 1.",
  ]);
});

Deno.test("readItemStats gives no lines for an item without stats", async () => {
  assertEquals(readItemStats(await savedAnswer("2589")), []);
  // A "Use:" line isn't a stat.
  assertEquals(readItemStats(await savedAnswer("6948")), []);
});

Deno.test("readItemStats turns character codes into text and leaves tags out", async () => {
  assertEquals(readItemStats(await savedAnswer("9808")), ["79 Armor", "<Random enchantment>"]);
  assertEquals(
    readItemStats({
      tooltip: "<!--rf--><b>A</b> &amp;&nbsp;B &#65;&#x42; &quot;&#39; &bogus; &#x110000;" +
        "<br>&lt;img src=x&gt; &amp;lt;<br><br>  <!--ps--><br>Equip:&nbsp;C<br>Use: D",
    }),
    ["A & B AB \"' &bogus; &#x110000;", "<img src=x> &lt;", "Equip: C"],
  );
});

Deno.test("readItemStats turns away odd answers", async () => {
  for (const answer of [null, undefined, "x", [], {}, { tooltip: 5 }]) {
    assertEquals(readItemStats(answer), null);
  }
  assertEquals(readItemStats(await savedAnswer("unknown")), null);
  assertEquals(readItemStats({ tooltip: "<!--rf-->+1 Stamina<!--ps-->".padEnd(20_001) }), null);
});

/**
 * A stand-in for fetch that answers each address in `answers` with that saved answer, and any
 * other address with Wowhead's 404. It records each address it is asked for.
 * @param {Record<string, string>} answers address → a file in tests/fixtures/wowhead/, without
 *   ".json"
 */
function savedAnswers(answers) {
  /** @type {string[]} */
  const asked = [];
  /** @param {string} url */
  const fetch = async (url) => {
    asked.push(url);
    const name = answers[url];
    const text = await Deno.readTextFile(`tests/fixtures/wowhead/${name ?? "unknown"}.json`);
    return new Response(text, { status: name === undefined ? 404 : 200 });
  };
  return { fetch, asked };
}

Deno.test("the stats loader asks for the item as it is, and keeps good answers", async () => {
  const bands = itemStatsUrl(15172, { bonusIds: [12752] });
  const fake = savedAnswers({ [bands]: "15172-bonus-12752" });
  const loadStats = createItemStatsLoader({ fetch: fake.fetch, timeoutMs: 1000 });
  const stats = ["55 Armor", "+4 Strength", "+5 Agility", "+8 Stamina"];
  assertEquals(await loadStats(15172, { bonusIds: [12752] }), stats);
  assertEquals(await loadStats(15172, { bonusIds: [12752] }), stats);
  assertEquals(fake.asked, [bands]);
});

Deno.test("the stats loader gives null for an unknown item and asks again next time", async () => {
  const fake = savedAnswers({});
  const loadStats = createItemStatsLoader({ fetch: fake.fetch, timeoutMs: 1000 });
  assertEquals(await loadStats(1, { bonusIds: [] }), null);
  assertEquals(await loadStats(1, { bonusIds: [] }), null);
  assertEquals(fake.asked, [itemDataUrl(1), itemDataUrl(1)]);
});

Deno.test("the stats loader gives null when the request fails or takes too long", async () => {
  const failing = createItemStatsLoader({
    fetch: () => Promise.reject(new TypeError("Failed to fetch")),
    timeoutMs: 1000,
  });
  assertEquals(await failing(1, { bonusIds: [] }), null);

  const notJson = createItemStatsLoader({
    fetch: () => Promise.resolve(new Response("<html>")),
    timeoutMs: 1000,
  });
  assertEquals(await notJson(1, { bonusIds: [] }), null);

  const fake = fakeFetch();
  const slow = createItemStatsLoader({ fetch: fake.fetch, timeoutMs: 20 });
  assertEquals(await slow(1, { bonusIds: [] }), null);
  assertEquals(fake.asked, [itemDataUrl(1)]);
});

import { assertEquals } from "@std/assert";
import {
  createItemInfoLoader,
  iconUrl,
  isItemInfo,
  itemDataUrl,
  itemPageUrl,
  readItemInfo,
  TOOLTIP_SCRIPT_URL,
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
 * arrives. The answers are real Response objects.
 */
function fakeFetch() {
  /** @type {string[]} */
  const asked = [];
  /** @type {Map<string, PromiseWithResolvers<Response>>} */
  const pending = new Map();
  /** @param {string} url */
  const fetch = (url) => {
    asked.push(url);
    const answer = Promise.withResolvers();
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
 */
function loaderFor(fake, cache = new Map()) {
  /** @type {number[]} */
  const loaded = [];
  let idle = 0;
  const loader = createItemInfoLoader({
    cache,
    fetch: fake.fetch,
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

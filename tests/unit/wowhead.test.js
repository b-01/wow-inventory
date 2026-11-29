import { assertEquals } from "@std/assert";
import {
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

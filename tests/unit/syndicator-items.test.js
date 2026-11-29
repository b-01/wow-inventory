import { assertEquals } from "@std/assert";
import { parseItemLink, toItem } from "../../js/syndicator.js";

Deno.test("parseItemLink reads the Forever |cnIQ format", () =>
  assertEquals(
    parseItemLink("|cnIQ2:|Hitem:1705::::::::1:1488:::::::::|h[Lesser Moonstone]|h|r"),
    { itemId: 1705, name: "Lesser Moonstone", quality: 2 },
  ));

Deno.test("parseItemLink reads the older |cffRRGGBB format", () =>
  assertEquals(
    parseItemLink("|cff1eff00|Hitem:2589::::::::60:::::|h[Linen Cloth]|h|r"),
    { itemId: 2589, name: "Linen Cloth", quality: 2 },
  ));

Deno.test("parseItemLink ignores a crafter ID", () =>
  assertEquals(
    parseItemLink(
      "|cnIQ2:|Hitem:3469::::::::6:1486::::::::Player-0000-00000000:|h[Copper Chain Boots]|h|r",
    ).name,
    "Copper Chain Boots",
  ));

Deno.test("parseItemLink leaves out an empty name", () =>
  assertEquals(parseItemLink("|cnIQ1:|Hitem:5::|h[]|h|r"), { itemId: 5, quality: 1 }));

Deno.test("parseItemLink returns nothing for junk", () => assertEquals(parseItemLink("hello"), {}));

Deno.test("toItem maps a full record", () =>
  assertEquals(
    toItem({
      itemID: 6948,
      itemCount: 1,
      quality: 1,
      iconTexture: 134414,
      isBound: true,
      hasLoot: false,
      itemLink: "|cnIQ1:|Hitem:6948::::::::42:1484::75:::::::|h[Hearthstone]|h|r",
    }),
    {
      itemId: 6948,
      count: 1,
      name: "Hearthstone",
      quality: 1,
      link: "|cnIQ1:|Hitem:6948::::::::42:1484::75:::::::|h[Hearthstone]|h|r",
      iconFileId: 134414,
      bound: true,
    },
  ));

Deno.test("toItem returns null for an empty slot", () => assertEquals(toItem({}), null));

Deno.test("toItem returns null for a non-table", () => assertEquals(toItem("x"), null));

Deno.test("toItem falls back to Item #id and count 1", () =>
  assertEquals(
    toItem({ itemID: 5, itemLink: "|cnIQ1:|Hitem:5::|h[]|h|r" }),
    { itemId: 5, count: 1, name: "Item #5", quality: 1, link: "|cnIQ1:|Hitem:5::|h[]|h|r" },
  ));

Deno.test("toItem takes the ID from the link when itemID is missing", () =>
  assertEquals(toItem({ itemLink: "|cnIQ1:|Hitem:2589::|h[Linen Cloth]|h|r" })?.itemId, 2589));

Deno.test("toItem prefers the quality field over the link", () =>
  assertEquals(
    toItem({ itemID: 1, quality: 4, itemLink: "|cnIQ1:|Hitem:1::|h[X]|h|r" })?.quality,
    4,
  ));

Deno.test("toItem turns expirationTime into expiresAt", () =>
  assertEquals(
    toItem({ itemID: 1, expirationTime: 1798501061 })?.expiresAt,
    new Date(1798501061 * 1000).toISOString(),
  ));

Deno.test("toItem leaves out an expirationTime that is not a real date", () =>
  assertEquals(toItem({ itemID: 1, expirationTime: 1e300 }), {
    itemId: 1,
    count: 1,
    name: "Item #1",
  }));

Deno.test("toItem uses count 1 when itemCount isn't a positive whole number", () => {
  for (const itemCount of [0, -3, 2.5, Infinity]) {
    assertEquals(toItem({ itemID: 1, itemCount })?.count, 1, `itemCount ${itemCount}`);
  }
});

Deno.test("toItem ignores an itemID that isn't a whole number", () => {
  assertEquals(
    toItem({ itemID: 2.5, itemLink: "|cnIQ1:|Hitem:2589::|h[Linen Cloth]|h|r" })?.itemId,
    2589,
  );
  assertEquals(toItem({ itemID: 2.5 }), null);
});

Deno.test("toItem leaves out quality and icon that aren't whole numbers", () => {
  const item = toItem({
    itemID: 1,
    quality: 1.5,
    iconTexture: Infinity,
    itemLink: "|cnIQ3:|Hitem:1::|h[X]|h|r",
  });
  assertEquals(item?.quality, 3);
  assertEquals(item !== null && Object.hasOwn(item, "iconFileId"), false);
});

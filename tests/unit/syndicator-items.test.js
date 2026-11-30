import { assertEquals } from "@std/assert";
import { parseItemLink, parseItemVariant, toItem } from "../../js/syndicator.js";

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

Deno.test("parseItemVariant finds nothing in a plain link", () =>
  assertEquals(
    parseItemVariant("|cnIQ1:|Hitem:6948::::::::42:1484::75:::::::|h[Hearthstone]|h|r"),
    { bonusIds: [] },
  ));

Deno.test("parseItemVariant reads the enchant", () =>
  assertEquals(
    parseItemVariant(
      "|cnIQ2:|Hitem:5739:8487:::::::42:1484::::::::Player-0000-00000000:|h[Barbaric Harness]|h|r",
    ),
    { enchantId: 8487, bonusIds: [] },
  ));

Deno.test("parseItemVariant reads the bonus ID of a random suffix", () =>
  assertEquals(
    parseItemVariant(
      "|cnIQ2:|Hitem:15172::::::::42:1484:::1:12752::::::|h[Potent Bands of the Beast]|h|r",
    ),
    { bonusIds: [12752] },
  ));

Deno.test("parseItemVariant leaves out the modifiers after the bonus IDs", () => {
  assertEquals(
    parseItemVariant(
      "|cnIQ2:|Hitem:9808::::::::42:1484::1:1:12745:1:28:6874:::::|h[Superior Leggings of the Sorcerer]|h|r",
    ),
    { bonusIds: [12745] },
  );
  assertEquals(
    parseItemVariant(
      "|cnIQ3:|Hitem:7723::::::::42:1484::1::1:28:5247:::::|h[Mograine's Might]|h|r",
    ),
    { bonusIds: [] },
  );
});

Deno.test("parseItemVariant reads several bonus IDs and an enchant together", () =>
  assertEquals(
    parseItemVariant("|cnIQ2:|Hitem:1:963:::::::42:1484:::3:10:20:30:1:28:5:::::|h[X]|h|r"),
    { enchantId: 963, bonusIds: [10, 20, 30] },
  ));

Deno.test("parseItemVariant reads an older link", () =>
  assertEquals(
    parseItemVariant("|cff1eff00|Hitem:2589:8487:::::::60:::::|h[Linen Cloth]|h|r"),
    { enchantId: 8487, bonusIds: [] },
  ));

Deno.test("parseItemVariant leaves out what isn't a whole number above 0", () => {
  assertEquals(parseItemVariant(undefined), { bonusIds: [] });
  assertEquals(parseItemVariant("hello"), { bonusIds: [] });
  assertEquals(parseItemVariant("|Hitem:1:0:::::::::::::|h[X]|h"), { bonusIds: [] });
  assertEquals(parseItemVariant("|Hitem:1:-5:::::::::::::|h[X]|h"), { bonusIds: [] });
  assertEquals(parseItemVariant("|Hitem:1:1e3:::::::::::::|h[X]|h"), { bonusIds: [] });
  // The links below have this layout, so each of them fails for the reason it shows.
  assertEquals(parseItemVariant("|Hitem:1:7:::::::::::1:10|h[X]|h"), {
    enchantId: 7,
    bonusIds: [10],
  });
  // Fewer bonus IDs than the count says, or one that isn't a number: none of them.
  assertEquals(parseItemVariant("|Hitem:1::::::::::::2:10|h[X]|h"), { bonusIds: [] });
  assertEquals(parseItemVariant("|Hitem:1::::::::::::2:10:x|h[X]|h"), { bonusIds: [] });
  assertEquals(parseItemVariant("|Hitem:1::::::::::::x:10|h[X]|h"), { bonusIds: [] });
});

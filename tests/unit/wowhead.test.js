import { assertEquals } from "@std/assert";
import { itemPageUrl } from "../../js/wowhead.js";

Deno.test("itemPageUrl points to the Forever item page (spec §6.10)", () => {
  assertEquals(itemPageUrl(6948), "https://www.wowhead.com/forever/item=6948");
});

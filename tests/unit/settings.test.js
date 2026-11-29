import { assertEquals } from "@std/assert";
import { DEFAULT_SETTINGS, normaliseSettings } from "../../js/settings.js";

Deno.test("normaliseSettings gives the defaults for anything that isn't an object", () => {
  for (const value of [null, "x", [], 5]) {
    assertEquals(normaliseSettings(value), DEFAULT_SETTINGS);
  }
});

Deno.test("normaliseSettings keeps booleans and replaces other values", () => {
  assertEquals(
    normaliseSettings({ includeGuildGold: true, showHidden: "yes", extra: 1 }),
    { includeGuildGold: true, showHidden: false },
  );
});

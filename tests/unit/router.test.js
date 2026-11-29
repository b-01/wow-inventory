import { assertEquals } from "@std/assert";
import { parseRoute } from "../../js/router.js";

/** @typedef {import("../../js/router.js").Route} Route */

Deno.test("parseRoute reads every address", () => {
  /** @type {Route} */
  const byGold = { page: "overview", sort: "gold" };
  /** @type {[string, Route][]} */
  const cases = [
    ["", byGold],
    ["#", byGold],
    ["#/", byGold],
    ["#/?sort=name", { page: "overview", sort: "name" }],
    ["#/?sort=gold", byGold],
    ["#/?sort=size", byGold],
    ["#/import", { page: "import" }],
    ["#/settings", { page: "settings" }],
    ["#/char/Alpha-R/bags", byGold],
    ["#/nonsense", byGold],
    ["#import", byGold],
  ];
  for (const [hash, route] of cases) {
    assertEquals(parseRoute(hash), route, hash);
  }
});

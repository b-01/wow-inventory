import { assertEquals } from "@std/assert";
import { formatMoney, formatMoneyPart, moneyParts } from "../../js/money.js";

Deno.test("formatMoney shows 0 as 0c", () => assertEquals(formatMoney(0), "0c"));

Deno.test("formatMoney leaves out zero parts", () => {
  assertEquals(formatMoney(5), "5c");
  assertEquals(formatMoney(1200), "12s");
  assertEquals(formatMoney(120000), "12g");
  assertEquals(formatMoney(10002), "1g 2c");
});

Deno.test("formatMoney groups thousands of gold", () => {
  assertEquals(formatMoney(12345678), "1,234g 56s 78c");
  assertEquals(formatMoney(1034032), "103g 40s 32c");
});

Deno.test("moneyParts splits copper", () => {
  assertEquals(moneyParts(12345678), [
    { value: 1234, unit: "g" },
    { value: 56, unit: "s" },
    { value: 78, unit: "c" },
  ]);
  assertEquals(moneyParts(0), [{ value: 0, unit: "c" }]);
});

Deno.test("formatMoneyPart groups thousands", () => {
  assertEquals(formatMoneyPart({ value: 1234, unit: "g" }), "1,234g");
  assertEquals(formatMoneyPart({ value: 5, unit: "c" }), "5c");
});

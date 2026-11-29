import { assert, assertEquals, assertStrictEquals, assertThrows } from "@std/assert";
import { LuaParseError, parseLua } from "../../js/lua-parser.js";

Deno.test("keyed fields", () => {
  assertEquals(parseLua('X = { ["a"] = 1, b = 2, [3] = "c", [-1] = true }').X, {
    a: 1,
    b: 2,
    "3": "c",
    "-1": true,
  });
});

Deno.test("boolean keys become the strings true and false", () => {
  assertEquals(parseLua("X = { [true] = 1, [false] = 2 }").X, { "true": 1, "false": 2 });
});

Deno.test("a table as a key is an error", () => {
  const error = assertThrows(() => parseLua("X = { [{}] = 1 }"), LuaParseError);
  assertStrictEquals(error.reason, "a table key must be a string, a number or true/false");
});

Deno.test("positional values with a trailing comma", () => {
  assertEquals(parseLua('X = { "a", "b", "c", }').X, { "1": "a", "2": "b", "3": "c" });
});

Deno.test("; separators, mixed with keyed fields", () => {
  assertEquals(parseLua("X = { 10; x = 1; 20 }").X, { "1": 10, x: 1, "2": 20 });
});

Deno.test("nested and empty tables", () => {
  assertEquals(parseLua("X = { {}, { {} } }").X, { "1": {}, "2": { "1": {} } });
});

Deno.test("WoW index comments", () => {
  assertEquals(parseLua('X = {\n"a", -- [1]\n"b", -- [2]\n}').X, { "1": "a", "2": "b" });
});

Deno.test("nil in tables is left out, but a positional nil uses up its index", () => {
  assertEquals(parseLua("X = { a = nil, 1, nil, 3 }").X, { "1": 1, "3": 3 });
});

Deno.test("several globals", () => {
  assertEquals(parseLua('A = 1\nB = {}\nC = "x"'), { A: 1, B: {}, C: "x" });
});

Deno.test("empty text", () => {
  assertEquals(parseLua(""), {});
});

Deno.test("__proto__ and constructor stay ordinary keys", () => {
  const x = /** @type {Record<string, unknown>} */ (
    parseLua('X = { ["__proto__"] = { polluted = true }, constructor = 1 }').X
  );
  assert(Object.hasOwn(x, "__proto__"));
  assertStrictEquals(Object.getPrototypeOf(x), Object.prototype);
  assertStrictEquals(/** @type {Record<string, unknown>} */ ({}).polluted, undefined);
  assertStrictEquals(x.constructor, 1);
});

Deno.test("a Windows file with a BOM, CRLF and a blank first line", () => {
  assertEquals(parseLua('﻿\r\nX = {\r\n["a"] = 1,\r\n}\r\n'), { X: { a: 1 } });
});

Deno.test("error line with LF line breaks", () => {
  const error = assertThrows(() => parseLua('X = {\n["a"] = ,\n}'), LuaParseError);
  assertStrictEquals(error.line, 2);
  assert(error.message.startsWith("Couldn't read the file at line 2:"), error.message);
});

Deno.test("error line with CRLF line breaks", () => {
  const error = assertThrows(() => parseLua('X = {\r\n["a"] = ,\r\n}'), LuaParseError);
  assertStrictEquals(error.line, 2);
});

Deno.test("unclosed string", () => {
  const error = assertThrows(() => parseLua('X = "abc'), LuaParseError);
  assertStrictEquals(error.line, 1);
  assertStrictEquals(error.reason, "string is not closed");
});

Deno.test("missing value at the end", () => {
  const error = assertThrows(() => parseLua("X ="), LuaParseError);
  assertStrictEquals(error.reason, "unexpected end of file");
});

Deno.test("missing name", () => {
  const error = assertThrows(() => parseLua("= 5"), LuaParseError);
  assertStrictEquals(error.line, 1);
});

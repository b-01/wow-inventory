import { assertEquals } from "@std/assert";
import { parseLua } from "../../js/lua-parser.js";

/**
 * Parses `X = <literal>` and returns the value of X.
 * @param {string} literal
 */
function valueOf(literal) {
  return parseLua(`X = ${literal}`).X;
}

Deno.test("numbers", () => {
  assertEquals(valueOf("42"), 42);
  assertEquals(valueOf("-7"), -7);
  assertEquals(valueOf("3.25"), 3.25);
  assertEquals(valueOf("1e3"), 1000);
  assertEquals(valueOf("-2.5E-1"), -0.25);
  assertEquals(valueOf("0x1F"), 31);
  assertEquals(valueOf(".5"), 0.5);
});

Deno.test("booleans and nil", () => {
  assertEquals(valueOf("true"), true);
  assertEquals(valueOf("false"), false);
  assertEquals(valueOf("nil"), null);
});

Deno.test("quotes", () => {
  assertEquals(valueOf(`"a'b"`), "a'b");
  assertEquals(valueOf(`'a"b'`), 'a"b');
});

Deno.test("simple escapes", () => {
  assertEquals(
    valueOf(String.raw`"\\ \" \' \n \t \r \a \b \f \v"`),
    "\\ \" ' \n \t \r \u0007 \u0008 \u000C \u000B",
  );
});

Deno.test("decimal escapes read at most 3 digits", () => {
  assertEquals(valueOf(String.raw`"\65\066\0671"`), "ABC1");
});

Deno.test("hex escape", () => {
  assertEquals(valueOf(String.raw`"\x41"`), "A");
});

Deno.test("\\z skips the line break and spaces after it", () => {
  assertEquals(valueOf('"a\\z\n   b"'), "ab");
});

Deno.test("unicode escape", () => {
  assertEquals(valueOf(String.raw`"\u{48}\u{20AC}"`), "H€");
});

Deno.test("backslash before a line break becomes a line break, with LF and CRLF", () => {
  assertEquals(valueOf('"one\\\ntwo"'), "one\ntwo");
  assertEquals(valueOf('"one\\\r\ntwo"'), "one\ntwo");
});

Deno.test("UTF-8 from byte escapes and raw text", () => {
  assertEquals(valueOf(String.raw`"\195\171"`), "ë");
  assertEquals(valueOf('"Zoë"'), "Zoë");
});

Deno.test("long strings", () => {
  assertEquals(valueOf(String.raw`[[a\nb]]`), String.raw`a\nb`);
  assertEquals(valueOf("[==[x]]y]==]"), "x]]y");
  assertEquals(valueOf("[[\nabc]]"), "abc");
});

Deno.test("long strings turn CRLF into LF", () => {
  assertEquals(valueOf("[[\r\na\r\nb]]"), "a\nb");
});

Deno.test("comments", () => {
  assertEquals(valueOf("--[[ c ]] 5 -- trailing"), 5);
  assertEquals(valueOf("--[==[ a ]] b ]==] 6"), 6);
});

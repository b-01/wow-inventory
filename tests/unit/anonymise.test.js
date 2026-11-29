import { assert, assertStringIncludes, assertThrows } from "@std/assert";
import { anonymise } from "../../tools/anonymise-fixture.js";

const SAMPLE = [
  "",
  "SYNDICATOR_DATA = {",
  '["Characters"] = {',
  '["Zed Real-Myrealm"] = {',
  '["details"] = { ["character"] = "Zed Real", ["realm"] = "Myrealm", ["guild"] = "Real Guild-Myrealm" },',
  '["mail"] = { { ["itemLink"] = "|cnIQ2:|Hitem:3469::::::::6:1486::::::::Player-1234-ABCDEF12:|h[Copper Chain Boots]|h|r" } },',
  "},",
  "},",
  '["Guilds"] = {',
  '["Real Guild-Myrealm"] = { ["details"] = { ["guild"] = "Real Guild", ["realm"] = "Myrealm" } },',
  "},",
  "}",
  "",
].join("\r\n");

Deno.test("anonymise replaces names, guilds, realms and crafter IDs", () => {
  const out = anonymise(SAMPLE);
  assertStringIncludes(out, '"Alpha Test-Testrealm"');
  assertStringIncludes(out, '"Alpha Test"');
  assertStringIncludes(out, '"Guild One-Testrealm"');
  assertStringIncludes(out, '"Guild One"');
  assertStringIncludes(out, "Player-0000-00000000");
  for (const secret of ["Zed Real", "Myrealm", "Real Guild", "1234-ABCDEF12"]) {
    assert(!out.includes(secret), `still contains ${secret}`);
  }
});

Deno.test("anonymise keeps everything else byte for byte", () => {
  const out = anonymise(SAMPLE);
  assertStringIncludes(out, "[Copper Chain Boots]");
  assert(out.startsWith("\r\nSYNDICATOR_DATA = {\r\n"));
  assert(!/[^\r]\n/.test(out), "every line break is still CRLF");
});

Deno.test("anonymise refuses to finish when a real name is still in the output", () => {
  // "Test" is part of the fake name "Alpha Test", so it can't be replaced away.
  assertThrows(
    () =>
      anonymise(
        'SYNDICATOR_DATA = { Characters = { ["Test-R"] = { details = { character = "Test" } } } }',
      ),
    Error,
    "still in the output",
  );
});

import {
  assert,
  assertEquals,
  assertInstanceOf,
  assertStrictEquals,
  assertThrows,
} from "@std/assert";
import {
  errorMessage,
  exportFileName,
  importText,
  UNEXPECTED_ERROR_MESSAGE,
} from "../../js/import-export.js";
import { LuaParseError } from "../../js/lua-parser.js";
import { DAMAGED_SNAPSHOT_MESSAGE, SnapshotError } from "../../js/snapshot.js";
import { NOT_SYNDICATOR_MESSAGE } from "../../js/syndicator.js";

/** @typedef {import("../../js/types.js").Snapshot} Snapshot */

const META = { importedAt: "2026-11-29T10:00:00.000Z" };

/** @type {Snapshot} */
const SNAPSHOT = {
  format: "fiv-snapshot",
  schemaVersion: 1,
  importedAt: "2026-11-01T08:00:00.000Z",
  characters: [{
    id: "A-R",
    name: "A",
    realm: "R",
    hidden: false,
    money: 0,
    bags: [],
    equipped: {},
    mail: [],
  }],
  guilds: [],
};

const DAMAGED_SNAPSHOT_TEXT = '{"format":"fiv-snapshot","schemaVersion":1}';

/**
 * Runs the function and returns what it threw.
 * @param {() => unknown} fn
 * @returns {unknown}
 */
function thrownBy(fn) {
  try {
    fn();
  } catch (error) {
    return error;
  }
  throw new Error("expected an error");
}

Deno.test("importText reads Lua", () => {
  const { snapshot, unknownKeys } = importText(
    'SYNDICATOR_DATA = { Characters = { ["A-R"] = { newThing = 1 } } }',
    META,
  );
  assertEquals(snapshot.characters[0].name, "A");
  assertEquals(snapshot.importedAt, META.importedAt);
  assertEquals(unknownKeys?.characters["A-R"], ["newThing"]);
});

Deno.test("importText reads a snapshot file with spaces around it and keeps its dates", () => {
  const { snapshot, unknownKeys } = importText("\n  " + JSON.stringify(SNAPSHOT) + "\n", META);
  assertEquals(snapshot, SNAPSHOT);
  assertStrictEquals(unknownKeys, null);
});

Deno.test("importText treats JSON that isn't a snapshot as Lua", () => {
  const error = thrownBy(() => importText('{"a": 1}', META));
  assertInstanceOf(error, LuaParseError);
  assertEquals(error.line, 1);
});

Deno.test("importText reports a damaged snapshot", () => {
  assertThrows(
    () => importText(DAMAGED_SNAPSHOT_TEXT, META),
    SnapshotError,
    DAMAGED_SNAPSHOT_MESSAGE,
  );
});

Deno.test("errorMessage passes on the plain messages", () => {
  assertEquals(
    errorMessage(thrownBy(() => importText("SYNDICATOR_CONFIG = {}", META))),
    NOT_SYNDICATOR_MESSAGE,
  );
  assertEquals(
    errorMessage(thrownBy(() => importText('X = "abc', META))),
    "Couldn't read the file at line 1: string is not closed.",
  );
  assertEquals(
    errorMessage(thrownBy(() => importText(DAMAGED_SNAPSHOT_TEXT, META))),
    DAMAGED_SNAPSHOT_MESSAGE,
  );
});

Deno.test("errorMessage hides unexpected errors", () => {
  const deep = "SYNDICATOR_DATA = " + "{".repeat(100_000) + "}".repeat(100_000);
  const error = thrownBy(() => importText(deep, META));
  assert(error instanceof RangeError, "very deep nesting should overflow the stack");
  assertEquals(errorMessage(error), UNEXPECTED_ERROR_MESSAGE);
  assertEquals(errorMessage("boom"), UNEXPECTED_ERROR_MESSAGE);
});

Deno.test("exportFileName uses local date and time", () => {
  assertEquals(
    exportFileName(new Date(2026, 10, 29, 9, 5)),
    "forever-inventory-2026-11-29-0905.json",
  );
  assertEquals(
    exportFileName(new Date(2027, 0, 3, 23, 59)),
    "forever-inventory-2027-01-03-2359.json",
  );
});

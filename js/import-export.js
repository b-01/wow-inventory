// Turns imported text (Syndicator's .lua file or an exported snapshot .json) into a snapshot,
// and names export files.

import { LuaParseError, parseLua } from "./lua-parser.js";
import { ImportError, normalise } from "./syndicator.js";
import { SnapshotError, validateSnapshot } from "./snapshot.js";

/** @typedef {import("./types.js").Snapshot} Snapshot */
/** @typedef {import("./syndicator.js").UnknownKeys} UnknownKeys */

/**
 * @typedef {object} ImportResult
 * @property {Snapshot} snapshot
 * @property {UnknownKeys | null} unknownKeys null for a snapshot .json file
 */

export const UNEXPECTED_ERROR_MESSAGE = "Couldn't read the file. It may be damaged.";

/**
 * Reads Syndicator's file or a snapshot file (spec §6.1). Text that starts with `{` and parses as
 * JSON with `"format": "fiv-snapshot"` is a snapshot. Anything else is read as Lua.
 * A snapshot file keeps its own `importedAt` and `sourceFileModified`, so `meta` is ignored for
 * it: export → import gives exactly the same snapshot.
 * @param {string} text
 * @param {{ importedAt: string, sourceFileModified?: string }} meta
 * @returns {ImportResult}
 * @throws {LuaParseError | ImportError | SnapshotError} and anything parseLua throws unexpectedly
 */
export function importText(text, meta) {
  const trimmed = text.trim();
  if (trimmed.startsWith("{")) {
    const json = parseJson(trimmed);
    if (typeof json === "object" && json !== null && json.format === "fiv-snapshot") {
      return { snapshot: validateSnapshot(json), unknownKeys: null };
    }
  }
  return normalise(parseLua(text), meta);
}

/**
 * The text to show the user for an import error. Errors this site doesn't expect (for example a
 * stack overflow from very deep nesting) get one plain message instead of their own.
 * @param {unknown} error
 * @returns {string}
 */
export function errorMessage(error) {
  if (
    error instanceof LuaParseError || error instanceof ImportError ||
    error instanceof SnapshotError
  ) {
    return error.message;
  }
  return UNEXPECTED_ERROR_MESSAGE;
}

/**
 * The name of an exported snapshot, in local time: `forever-inventory-YYYY-MM-DD-HHmm.json`.
 * @param {Date} date
 * @returns {string}
 */
export function exportFileName(date) {
  const pad = (/** @type {number} */ n) => String(n).padStart(2, "0");
  const day = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  return `forever-inventory-${day}-${pad(date.getHours())}${pad(date.getMinutes())}.json`;
}

/**
 * @param {string} text
 * @returns {any} undefined when the text isn't JSON
 */
function parseJson(text) {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

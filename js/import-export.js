// Turns imported text (Syndicator's .lua file or an exported snapshot .json) into a snapshot,
// names export files, runs the import screen and downloads exports. Only setupImport,
// clearImportScreen and downloadSnapshot touch the page, so the rest can be tested without a
// browser.

import { byId, isDebugMode } from "./dom.js";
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
const READING_MESSAGE = "Reading the file…";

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
 * Downloads the snapshot as a minified .json file (spec §6.3).
 * @param {Snapshot} snapshot
 * @param {Date} now gives the file its name
 */
export function downloadSnapshot(snapshot, now) {
  const blob = new Blob([JSON.stringify(snapshot)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = exportFileName(now);
  link.click();
  // Some browsers, Safari among them, still read the URL after click() returns, so it is freed
  // a while later instead of right away.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/**
 * Connects the import screen: the file picker, a file dropped anywhere on the page, the paste box,
 * the debug panel (with `?debug=1` in the URL) and the button that copies the file path.
 * @param {{ onStart: () => void, onImported: (result: ImportResult) => void }} handlers onStart
 *   runs when an import begins, so the page can show the Import screen and its messages: a file
 *   can be dropped on any page. onImported runs after every successful import, and never after a
 *   failed one.
 */
export function setupImport({ onStart, onImported }) {
  const fileInput = byId("file-input", HTMLInputElement);
  const dropZone = byId("drop-zone", HTMLElement);
  const paste = byId("paste", HTMLTextAreaElement);
  const status = byId("status", HTMLElement);

  /**
   * @param {() => Promise<{ text: string, sourceFileModified?: string }>} read
   */
  async function run(read) {
    onStart();
    status.classList.remove("error");
    status.textContent = READING_MESSAGE;
    await nextFrame();
    /** @type {ImportResult} */
    let result;
    try {
      const { text, sourceFileModified } = await read();
      result = importText(text, { importedAt: new Date().toISOString(), sourceFileModified });
    } catch (error) {
      status.textContent = errorMessage(error);
      status.classList.add("error");
      return;
    }
    status.textContent = "";
    onImported(result);
    showUnknownKeys(result.unknownKeys);
  }

  /** @param {File} file */
  function importFile(file) {
    void run(async () => ({
      text: await file.text(),
      sourceFileModified: new Date(file.lastModified).toISOString(),
    }));
  }

  fileInput.addEventListener("change", () => {
    const file = fileInput.files?.[0];
    // Clearing the input lets the same file be chosen again after WoW has updated it.
    fileInput.value = "";
    if (file) importFile(file);
  });

  byId("import-paste", HTMLButtonElement).addEventListener("click", () => {
    void run(() => Promise.resolve({ text: paste.value }));
  });

  // Drag events fire again for every element the pointer crosses, so count them to know when the
  // drag has really left the page.
  let dragDepth = 0;
  document.addEventListener("dragenter", () => {
    dragDepth++;
    dropZone.classList.add("dragging");
  });
  document.addEventListener("dragleave", () => {
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0) dropZone.classList.remove("dragging");
  });
  // Without this, a file dropped outside the drop zone would be opened by the browser.
  document.addEventListener("dragover", (event) => event.preventDefault());
  document.addEventListener("drop", (event) => {
    event.preventDefault();
    dragDepth = 0;
    dropZone.classList.remove("dragging");
    const file = event.dataTransfer?.files[0];
    if (file) importFile(file);
  });

  const copyButton = byId("copy-path", HTMLButtonElement);
  copyButton.addEventListener("click", async () => {
    try {
      // navigator.clipboard is missing on plain http pages other than localhost.
      await navigator.clipboard.writeText(byId("file-path", HTMLElement).textContent ?? "");
      copyButton.textContent = "Copied";
    } catch {
      copyButton.textContent = "Copy failed";
    }
  });
}

/**
 * Empties the import screen: the paste box, the status line and the debug panel. "Delete all
 * data" uses it so that nothing read from the file stays on the page.
 */
export function clearImportScreen() {
  byId("paste", HTMLTextAreaElement).value = "";
  const status = byId("status", HTMLElement);
  status.textContent = "";
  status.classList.remove("error");
  byId("debug", HTMLElement).hidden = true;
  byId("unknown-keys", HTMLUListElement).replaceChildren();
}

/**
 * Fills the debug panel. It shows only with `?debug=1` in the URL and after a Lua import.
 * @param {UnknownKeys | null} unknownKeys
 */
function showUnknownKeys(unknownKeys) {
  const panel = byId("debug", HTMLElement);
  const show = unknownKeys !== null && isDebugMode();
  panel.hidden = !show;
  if (!show) return;

  const lines = [];
  if (unknownKeys.data.length > 0) lines.push(`Data: ${unknownKeys.data.join(", ")}`);
  for (const [id, keys] of Object.entries(unknownKeys.characters)) {
    lines.push(`Character ${id}: ${keys.join(", ")}`);
  }
  for (const [id, keys] of Object.entries(unknownKeys.guilds)) {
    lines.push(`Guild ${id}: ${keys.join(", ")}`);
  }
  if (lines.length === 0) lines.push("No unknown keys.");
  byId("unknown-keys", HTMLUListElement).replaceChildren(...lines.map((line) => {
    const item = document.createElement("li");
    item.textContent = line;
    return item;
  }));
}

/**
 * Waits until the browser has drawn the page once, so a message set just before shows up before
 * a long import blocks the page (spec §6.1 asks for a spinner).
 * @returns {Promise<void>}
 */
function nextFrame() {
  return new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0)));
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

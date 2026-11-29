// Starts the site: loads the saved snapshot, fills the header and connects the import screen.
// The snapshot being shown lives in `current` and nowhere else; the header is always drawn from it.

import { byId } from "./dom.js";
import { setupImport } from "./import-export.js";
import { summarise } from "./snapshot.js";
import { loadSnapshot, openStorage, saveSnapshot } from "./storage.js";

/** @typedef {import("./types.js").Snapshot} Snapshot */
/** @typedef {import("./import-export.js").ImportResult} ImportResult */

const NO_STORAGE_MESSAGE =
  "This browser doesn't let the site save data. Imports still work, but are gone when you close the page.";

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });
const storage = openStorage();
const notice = byId("notice", HTMLElement);

/** @type {Snapshot | null} */
let current = null;

/** Shows the import date, the file date and the summary of `current`, or hides them. */
function renderHeader() {
  const importedAt = byId("imported-at", HTMLElement);
  const fileSavedAt = byId("file-saved-at", HTMLElement);
  const summary = byId("summary", HTMLElement);
  importedAt.hidden = current === null;
  summary.hidden = current === null;
  fileSavedAt.hidden = current?.sourceFileModified === undefined;
  if (current === null) return;

  importedAt.textContent = `Imported: ${formatDate(current.importedAt)}`;
  fileSavedAt.textContent = `File saved by WoW: ${formatDate(current.sourceFileModified)}`;
  summary.textContent = summarise(current);
}

/**
 * Formats an ISO 8601 date in the browser's language. A date that can't be read is shown as it
 * is, because a snapshot file only guarantees that it is a string.
 * @param {string | undefined} iso
 * @returns {string}
 */
function formatDate(iso) {
  const date = new Date(iso ?? "");
  return Number.isNaN(date.getTime()) ? iso ?? "" : dateFormat.format(date);
}

/** @param {ImportResult} result */
function onImported(result) {
  current = result.snapshot;
  renderHeader();
  const saved = saveSnapshot(storage, current);
  if (saved.ok) {
    notice.textContent = "";
  } else if (saved.reason === "unavailable") {
    notice.textContent = NO_STORAGE_MESSAGE;
  }
}

if (storage === null) notice.textContent = NO_STORAGE_MESSAGE;
const loaded = loadSnapshot(storage);
if (loaded.status === "ok") current = loaded.snapshot;
renderHeader();
setupImport({ onImported });

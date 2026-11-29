// Starts the site: loads the saved snapshot, fills the header and connects the import screen,
// export and "Delete all data". The snapshot being shown lives in `current` and nowhere else; the
// header is always drawn from it.

import { byId } from "./dom.js";
import { clearImportScreen, downloadSnapshot, setupImport } from "./import-export.js";
import { summarise } from "./snapshot.js";
import {
  clearItemCache,
  deleteAllData,
  loadSnapshot,
  openStorage,
  saveSnapshot,
} from "./storage.js";

/** @typedef {import("./types.js").Snapshot} Snapshot */
/** @typedef {import("./import-export.js").ImportResult} ImportResult */

const NO_STORAGE_MESSAGE =
  "This browser doesn't let the site save data. Imports still work, but are gone when you close the page.";
const NOT_SAVED_MESSAGE = "The data is shown, but it isn't saved yet.";
const STILL_FULL_MESSAGE =
  "Storage is still full. The data is shown, but it will be gone when you close the page.";
const UNREADABLE_MESSAGE =
  "Your saved data can't be read by this version of the site. Import the file again.";
const DELETE_QUESTION = "Delete all data this site saved in this browser? This can't be undone.";
const DELETED_MESSAGE = "All data deleted.";

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });
const storage = openStorage();
const notice = byId("notice", HTMLElement);
const storageFull = byId("storage-full", HTMLElement);
const exportButton = byId("export", HTMLButtonElement);

/** @type {Snapshot | null} */
let current = null;

/** Shows the import date, the file date, the summary and Export for `current`, or hides them. */
function renderHeader() {
  const importedAt = byId("imported-at", HTMLElement);
  const fileSavedAt = byId("file-saved-at", HTMLElement);
  const summary = byId("summary", HTMLElement);
  importedAt.hidden = current === null;
  summary.hidden = current === null;
  exportButton.hidden = current === null;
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
  storageFull.hidden = saved.ok || saved.reason !== "full";
  if (saved.ok) {
    notice.textContent = "";
  } else {
    notice.textContent = saved.reason === "full" ? NOT_SAVED_MESSAGE : NO_STORAGE_MESSAGE;
  }
}

exportButton.addEventListener("click", () => {
  if (current !== null) downloadSnapshot(current, new Date());
});

byId("clear-cache", HTMLButtonElement).addEventListener("click", () => {
  clearItemCache(storage);
  storageFull.hidden = true;
  if (current === null) return;
  const saved = saveSnapshot(storage, current);
  if (saved.ok) {
    notice.textContent = "";
  } else {
    notice.textContent = saved.reason === "full" ? STILL_FULL_MESSAGE : NO_STORAGE_MESSAGE;
  }
});

byId("delete-all", HTMLButtonElement).addEventListener("click", () => {
  if (!confirm(DELETE_QUESTION)) return;
  deleteAllData(storage);
  current = null;
  renderHeader();
  clearImportScreen();
  storageFull.hidden = true;
  notice.textContent = DELETED_MESSAGE;
});

if (storage === null) notice.textContent = NO_STORAGE_MESSAGE;
const loaded = loadSnapshot(storage);
if (loaded.status === "ok") current = loaded.snapshot;
if (loaded.status === "unreadable") notice.textContent = UNREADABLE_MESSAGE;
renderHeader();
setupImport({ onImported });

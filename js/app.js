// Starts the site: loads the saved snapshot and settings, fills the header, shows the page the
// address asks for and connects the import screen, export, the settings and "Delete all data".
// The snapshot being shown lives in `current` and the settings in `settings`, and nowhere else;
// the header, the pages and the checkboxes are always drawn from them.

import { byId, isDebugMode } from "./dom.js";
import { clearImportScreen, downloadSnapshot, setupImport } from "./import-export.js";
import { pageToShow, parseRoute } from "./router.js";
import { normaliseSettings } from "./settings.js";
import { summarise } from "./snapshot.js";
import { clearOverview, overviewModel, renderOverview } from "./views/overview.js";
import { clearCharacter, renderCharacter } from "./views/character.js";
import {
  clearItemSheet,
  closeItemSheet,
  openItemSheet,
  setupItemSheet,
} from "./views/item-sheet.js";
import { itemPlaces } from "./search.js";
import {
  clearItemCache,
  deleteAllData,
  loadSettings,
  loadSnapshot,
  openStorage,
  saveSettings,
  saveSnapshot,
} from "./storage.js";

/** @typedef {import("./types.js").Snapshot} Snapshot */
/** @typedef {import("./import-export.js").ImportResult} ImportResult */
/** @typedef {import("./router.js").Page} Page */
/** @typedef {import("./settings.js").Settings} Settings */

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
let settings = loadSettings(storage);

/**
 * Each page's section, and the address its nav link points to. A character page has no link, and
 * the search page is reached from the search box.
 */
const PAGES = /** @type {const} */ ({
  overview: "#/",
  import: "#/import",
  settings: "#/settings",
  character: null,
  search: null,
});

/** @type {Page | null} */
let shownPage = null;

/**
 * Shows the page the address asks for and hides the others. `pageToShow` picks the page, for
 * example the Import screen when there is no data (spec §5.1).
 */
function render() {
  const route = parseRoute(location.hash);
  const page = pageToShow(route, current, settings);
  // Drawing the page again removes the tile that opened the sheet, for example after the
  // browser's Back, so the sheet closes.
  closeItemSheet();
  if (current === null) {
    clearOverview();
    clearCharacter();
    clearItemSheet();
  } else if (page === "overview") {
    const sort = route.page === "overview" ? route.sort : "gold";
    renderOverview(overviewModel(current, settings, sort), sort);
  } else if (page === "character" && route.page === "character") {
    renderCharacter(current, route.id, route.tab, settings, characterActions, new Date());
  }
  // Another page starts at its top. The first render leaves the browser's own scroll position
  // alone, and a new sort keeps it.
  if (shownPage !== null && page !== shownPage) scrollTo(0, 0);
  shownPage = page;
  renderSettings();
  for (const [id, href] of Object.entries(PAGES)) {
    byId(id, HTMLElement).hidden = id !== page;
    if (href === null) continue;
    const link = byId("nav", HTMLElement).querySelector(`a[href="${href}"]`);
    if (id === page) link?.setAttribute("aria-current", "page");
    else link?.removeAttribute("aria-current");
  }
}

/** Shows the import date, the file date, the summary and Export for `current`, or hides them. */
function renderHeader() {
  const importedAt = byId("imported-at", HTMLElement);
  const fileSavedAt = byId("file-saved-at", HTMLElement);
  const summary = byId("summary", HTMLElement);
  importedAt.hidden = current === null;
  summary.hidden = current === null;
  exportButton.hidden = current === null;
  fileSavedAt.hidden = current?.sourceFileModified === undefined;
  if (current === null) {
    // Hidden lines still keep their text, so it is removed with the data.
    importedAt.textContent = "";
    fileSavedAt.textContent = "";
    summary.textContent = "";
    return;
  }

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
  // In debug mode the Import screen stays, so the list of unknown keys can be read.
  location.hash = isDebugMode() ? "#/import" : "#/";
  render();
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
  render();
});

const guildGoldBox = byId("setting-guild-gold", HTMLInputElement);
const showHiddenBox = byId("setting-show-hidden", HTMLInputElement);
const bagViewSelect = byId("setting-bag-view", HTMLSelectElement);

/** Sets the checkboxes and the select on the Settings page from `settings`. */
function renderSettings() {
  guildGoldBox.checked = settings.includeGuildGold;
  showHiddenBox.checked = settings.showHidden;
  bagViewSelect.value = settings.bagView;
}

/**
 * Saves a change to the settings and draws the page again with it.
 * @param {Partial<Settings>} change
 */
function changeSettings(change) {
  settings = { ...settings, ...change };
  saveSettings(storage, settings);
  render();
}

/** @type {import("./views/character.js").CharacterActions} */
const characterActions = {
  onOpen: (item) => {
    if (current !== null) openItemSheet(item, itemPlaces(current, settings, item.itemId));
  },
  onBagView: (view) => changeSettings({ bagView: view }),
};

guildGoldBox.addEventListener("change", () => {
  changeSettings({ includeGuildGold: guildGoldBox.checked });
});
showHiddenBox.addEventListener("change", () => {
  changeSettings({ showHidden: showHiddenBox.checked });
});
bagViewSelect.addEventListener("change", () => {
  changeSettings({ bagView: normaliseSettings({ bagView: bagViewSelect.value }).bagView });
});

if (storage === null) notice.textContent = NO_STORAGE_MESSAGE;
const loaded = loadSnapshot(storage);
if (loaded.status === "ok") current = loaded.snapshot;
if (loaded.status === "unreadable") notice.textContent = UNREADABLE_MESSAGE;
renderHeader();
setupImport({ onStart: () => location.hash = "#/import", onImported });
setupItemSheet();
addEventListener("hashchange", render);
render();

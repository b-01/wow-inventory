// Starts the site: loads the saved snapshot and settings, fills the header, shows the page the
// address asks for and connects the import screen, export, the settings and "Delete all data".
// The snapshot being shown lives in `current` and the settings in `settings`, and nowhere else;
// the header, the pages and the checkboxes are always drawn from them. Wowhead's item data lives
// in `itemCache`, which the loader fills and the tiles' icons are drawn from.

import { byId, isDebugMode } from "./dom.js";
import { clearImportScreen, downloadSnapshot, setupImport } from "./import-export.js";
import { pageTitle, pageToShow, parseRoute, searchHref } from "./router.js";
import { normaliseSettings } from "./settings.js";
import { summarise } from "./snapshot.js";
import { clearOverview, overviewModel, renderOverview } from "./views/overview.js";
import { clearCharacter, renderCharacter } from "./views/character.js";
import {
  clearItemSheet,
  closeItemSheet,
  openItemSheet,
  setupItemSheet,
  showItemStats,
} from "./views/item-sheet.js";
import { clearSearch, renderSearch } from "./views/search-view.js";
import { showIcons } from "./views/slots.js";
import { parseItemVariant } from "./syndicator.js";
import {
  createItemInfoLoader,
  createItemStatsLoader,
  ITEM_REQUEST_TIMEOUT_MS,
  TOOLTIP_SCRIPT_URL,
  TOOLTIP_SETTINGS,
  withWowheadNames,
} from "./wowhead.js";
import { EMPTY_SEARCH, itemPlaces, searchChips, searchItems } from "./search.js";
import {
  askToKeepData,
  clearItemCache,
  deleteAllData,
  loadItemCache,
  loadSettings,
  loadSnapshot,
  openStorage,
  saveItemCache,
  saveSettings,
  saveSnapshot,
} from "./storage.js";

/** @typedef {import("./types.js").Snapshot} Snapshot */
/** @typedef {import("./import-export.js").ImportResult} ImportResult */
/** @typedef {import("./router.js").Page} Page */
/** @typedef {import("./settings.js").Settings} Settings */
/** @typedef {import("./search.js").SearchRequest} SearchRequest */
/** @typedef {import("./storage.js").SaveResult} SaveResult */

const NO_STORAGE_MESSAGE =
  "This browser doesn't let the site save data. Imports still work, but are gone when you close the page.";
const NOT_SAVED_MESSAGE = "The data is shown, but it isn't saved yet.";
const STILL_FULL_MESSAGE =
  "Storage is still full. The data is shown, but it will be gone when you close the page.";
const SETTING_NOT_SAVED_MESSAGE = "The setting is changed, but it isn't saved yet.";
const SETTING_STILL_FULL_MESSAGE =
  "Storage is still full. The setting is changed, but it will be gone when you close the page.";
const UNREADABLE_MESSAGE =
  "Your saved data can't be read by this version of the site. Import the file again.";
const DELETE_QUESTION = "Delete all data this site saved in this browser? This can't be undone.";
const DELETED_MESSAGE = "All data deleted.";
/** How long typing in the search box waits before showing results (spec §6.9). */
const SEARCH_DELAY_MS = 150;

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });
const storage = openStorage();
const notice = byId("notice", HTMLElement);
const storageFull = byId("storage-full", HTMLElement);
const exportButton = byId("export", HTMLButtonElement);
const searchForm = byId("search-form", HTMLFormElement);
const searchBox = byId("search-box", HTMLInputElement);
const pageAnnouncer = byId("page-announcer", HTMLElement);

/** @type {Snapshot | null} */
let current = null;
let settings = loadSettings(storage);

/** Wowhead's name, quality and icon of each item, kept for 30 days (spec §6.2). */
const itemCache = loadItemCache(storage, Date.now());
const itemInfo = createItemInfoLoader({
  cache: itemCache,
  // Requests still waiting when the setting is turned off fail instead of going out (spec §6.11).
  fetch: (url, signal) =>
    settings.wowhead ? fetch(url, { signal }) : Promise.reject(new Error("Wowhead is off")),
  timeoutMs: ITEM_REQUEST_TIMEOUT_MS,
  now: () => Date.now(),
  onLoaded: (itemId) => showIcons(document, iconOf, itemId),
  // A cache that can't be saved only costs a few requests next time, so the result is ignored.
  // After "Delete all data" a request that ends late saves nothing.
  onIdle: () => {
    if (current !== null) saveItemCache(storage, itemCache);
  },
});

/** Wowhead's stats of each item the sheet showed, kept until the page is loaded again. */
const loadStats = createItemStatsLoader({
  fetch: (url, signal) => fetch(url, { signal }),
  timeoutMs: ITEM_REQUEST_TIMEOUT_MS,
});

/**
 * @param {number} itemId
 * @returns {string | undefined} the icon name, if Wowhead is on and gave one
 */
function iconOf(itemId) {
  return settings.wowhead ? itemInfo.info(itemId)?.icon : undefined;
}

/** Set once Wowhead's tooltip script is on the page. A loaded script can't be removed again. */
let tooltipScriptAdded = false;

/**
 * Adds Wowhead's tooltip script, once, on a device with a mouse and while Wowhead is on. Phones
 * don't get it: they have no hover, and a tap opens the item sheet (spec §6.5).
 */
function addTooltipScript() {
  if (tooltipScriptAdded || !settings.wowhead) return;
  if (!matchMedia("(hover: hover) and (pointer: fine)").matches) return;
  tooltipScriptAdded = true;
  // The script reads its settings from window.whTooltips when it starts.
  Object.assign(window, { whTooltips: { ...TOOLTIP_SETTINGS } });
  const script = document.createElement("script");
  script.src = TOOLTIP_SCRIPT_URL;
  document.head.append(script);
}

/**
 * Puts the known icons on the tiles in `root` and asks Wowhead about the items still without
 * one. Only what is shown is asked for (spec §6.10).
 * @param {HTMLElement} root
 */
function loadIcons(root) {
  if (settings.wowhead) itemInfo.request(showIcons(root, iconOf));
}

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
/** The title of the page shown, or null before the first render. */
/** @type {string | null} */
let shownTitle = null;

/** Set while typing waits for SEARCH_DELAY_MS. Then the box is newer than the address. */
/** @type {number | undefined} */
let searchTimer;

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
    clearSearch();
  } else if (page === "overview") {
    const sort = route.page === "overview" ? route.sort : "gold";
    renderOverview(overviewModel(shown(current), settings, sort), sort);
  } else if (page === "character" && route.page === "character") {
    renderCharacter(shown(current), route.id, route.tab, settings, characterActions, new Date());
  } else if (page === "search" && route.page === "search") {
    const named = shown(current);
    const results = searchItems(named, settings, route.search);
    renderSearch(route.search, results, searchChips(named, settings), searchActions);
  }
  if (current !== null) {
    loadIcons(byId(page, HTMLElement));
    addTooltipScript();
  }
  // The box shows the search's query, and is empty on every other page. While typing waits, the
  // box is newer than the address and is left alone. Setting the same text again would move the
  // caret, so the box is only set when its text differs.
  if (page !== "search") cancelTyping();
  const query = page === "search" && route.page === "search" ? route.search.query : "";
  if (searchTimer === undefined && searchBox.value !== query) searchBox.value = query;
  // Another page starts at its top. The first render leaves the browser's own scroll position
  // alone, and a new sort keeps it.
  if (shownPage !== null && page !== shownPage) scrollTo(0, 0);
  shownPage = page;
  // A screen reader reads the new page's title from the hidden status line. The focus stays where
  // it is, so typing in the search box goes on. The first render announces nothing, and a render
  // of the same page, like each key typed into a search, says it only once.
  const title = pageTitle(page, route, current);
  document.title = `${title} · Forever Inventory`;
  if (shownTitle !== null && title !== shownTitle) pageAnnouncer.textContent = title;
  shownTitle = title;
  renderSettings();
  for (const [id, href] of Object.entries(PAGES)) {
    byId(id, HTMLElement).hidden = id !== page;
    if (href === null) continue;
    const link = byId("nav", HTMLElement).querySelector(`a[href="${href}"]`);
    if (id === page) link?.setAttribute("aria-current", "page");
    else link?.removeAttribute("aria-current");
  }
}

/**
 * What the pages show of a snapshot: with Wowhead on, items the file left unnamed get Wowhead's
 * name and quality when known. `current` itself keeps what the file says.
 * @param {Snapshot} snapshot
 * @returns {Snapshot}
 */
function shown(snapshot) {
  return settings.wowhead ? withWowheadNames(snapshot, itemInfo.info) : snapshot;
}

/** Shows the import date, the file date, the summary and Export for `current`, or hides them. */
function renderHeader() {
  const importedAt = byId("imported-at", HTMLElement);
  const fileSavedAt = byId("file-saved-at", HTMLElement);
  const summary = byId("summary", HTMLElement);
  importedAt.hidden = current === null;
  summary.hidden = current === null;
  exportButton.hidden = current === null;
  searchForm.hidden = current === null;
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
    // The answer changes nothing on the page, so it isn't waited for.
    void askToKeepData(navigator.storage);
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
  // Emptied in memory too, or the next save would write it back.
  itemInfo.clear();
  storageFull.hidden = true;
  // Both are saved again, because either one may be what didn't fit. The snapshot goes first and
  // its message wins: losing the data matters more than losing a setting.
  /** @type {SaveResult} */
  const snapshotSaved = current === null ? { ok: true } : saveSnapshot(storage, current);
  const settingsSaved = saveSettings(storage, settings);
  if (!snapshotSaved.ok) {
    notice.textContent = snapshotSaved.reason === "full" ? STILL_FULL_MESSAGE : NO_STORAGE_MESSAGE;
  } else if (!settingsSaved.ok) {
    notice.textContent = settingsSaved.reason === "full"
      ? SETTING_STILL_FULL_MESSAGE
      : NO_STORAGE_MESSAGE;
  } else {
    notice.textContent = "";
  }
});

byId("delete-all", HTMLButtonElement).addEventListener("click", () => {
  if (!confirm(DELETE_QUESTION)) return;
  deleteAllData(storage);
  itemInfo.clear();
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
const wowheadBox = byId("setting-wowhead", HTMLInputElement);

/** Sets the checkboxes and the select on the Settings page from `settings`. */
function renderSettings() {
  guildGoldBox.checked = settings.includeGuildGold;
  showHiddenBox.checked = settings.showHidden;
  bagViewSelect.value = settings.bagView;
  wowheadBox.checked = settings.wowhead;
}

/**
 * Saves a change to the settings and draws the page again with it.
 * @param {Partial<Settings>} change
 */
function changeSettings(change) {
  settings = { ...settings, ...change };
  showSettingsSaved(saveSettings(storage, settings));
  render();
}

/**
 * Says when the settings couldn't be saved; they still work until the page is closed. A message
 * that the snapshot isn't saved matters more, so it stays. A later save that works removes the
 * settings message again, but leaves a message about the snapshot alone.
 * @param {SaveResult} saved
 */
function showSettingsSaved(saved) {
  if (!saved.ok) {
    if (saved.reason === "full") storageFull.hidden = false;
    if (notice.textContent === NOT_SAVED_MESSAGE || notice.textContent === STILL_FULL_MESSAGE) {
      return;
    }
    notice.textContent = saved.reason === "full" ? SETTING_NOT_SAVED_MESSAGE : NO_STORAGE_MESSAGE;
  } else if (
    notice.textContent === SETTING_NOT_SAVED_MESSAGE ||
    notice.textContent === SETTING_STILL_FULL_MESSAGE
  ) {
    notice.textContent = "";
    storageFull.hidden = true;
  }
}

/** @type {import("./views/character.js").CharacterActions} */
const characterActions = {
  onOpen: (item) => {
    if (current === null) return;
    openItemSheet(
      item,
      itemPlaces(current, settings, item.itemId),
      settings.wowhead ? "loading" : "off",
    );
    loadIcons(byId("item-sheet", HTMLElement));
    if (settings.wowhead) {
      loadStats(item.itemId, parseItemVariant(item.link))
        .then((stats) => showItemStats(item, stats ?? "failed"));
    }
  },
  onBagView: (view) => changeSettings({ bagView: view }),
};

/** @type {import("./views/search-view.js").SearchActions} */
const searchActions = { onChange: replaceSearch };

/**
 * Shows the results for the box's text. From another page this opens the search as one new
 * history entry; on the search page it replaces the address. So Back leaves the search in one
 * step, however long the typing was (spec §6.9).
 */
function showTypedSearch() {
  cancelTyping();
  const route = parseRoute(location.hash);
  if (route.page === "search") replaceSearch({ ...route.search, query: searchBox.value });
  // From another page, an empty box opens nothing: the person typed and deleted again, or
  // pressed Enter without typing.
  else if (searchBox.value.trim() !== "") {
    location.hash = searchHref({ ...EMPTY_SEARCH, query: searchBox.value });
  }
}

/**
 * Puts the search in the address without a new history entry, and draws it.
 * @param {SearchRequest} request
 */
function replaceSearch(request) {
  history.replaceState(null, "", searchHref(request));
  // replaceState doesn't fire hashchange, so the page is drawn here.
  render();
}

function cancelTyping() {
  clearTimeout(searchTimer);
  searchTimer = undefined;
}

searchBox.addEventListener("input", () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(showTypedSearch, SEARCH_DELAY_MS);
});
searchForm.addEventListener("submit", (event) => {
  event.preventDefault();
  showTypedSearch();
  // Enter shows the results at once and closes a phone's keyboard, so they can be seen.
  searchBox.blur();
});

guildGoldBox.addEventListener("change", () => {
  changeSettings({ includeGuildGold: guildGoldBox.checked });
});
showHiddenBox.addEventListener("change", () => {
  changeSettings({ showHidden: showHiddenBox.checked });
});
bagViewSelect.addEventListener("change", () => {
  changeSettings({ bagView: normaliseSettings({ bagView: bagViewSelect.value }).bagView });
});
wowheadBox.addEventListener("change", () => {
  changeSettings({ wowhead: wowheadBox.checked });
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

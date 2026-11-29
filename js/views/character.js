// A character's page (spec §6.5–6.7): the bags, the bank, the equipped items and the mail. The
// paper doll of the Equipped tab is in paperdoll.js. slotGroups, timeLeft and guildName work out
// what to show and need no page, so Deno can test them. renderCharacter draws the page, and puts
// every text from the file in with textContent only.

import { byId, element, moneyElement, withClass } from "../dom.js";
import { characterHref } from "../router.js";
import { KEYRING_ID } from "../syndicator.js";
import { characterDescription } from "./overview.js";
import { renderPaperDoll } from "./paperdoll.js";
import { slotElement, slotGrid } from "./slots.js";

/** @typedef {import("../types.js").Snapshot} Snapshot */
/** @typedef {import("../types.js").Character} Character */
/** @typedef {import("../types.js").Container} Container */
/** @typedef {import("../types.js").Item} Item */
/** @typedef {import("../settings.js").Settings} Settings */
/** @typedef {import("../settings.js").BagView} BagView */
/** @typedef {import("../router.js").CharacterTab} CharacterTab */

/**
 * What the page asks app.js to do.
 * @typedef {object} CharacterActions
 * @property {(item: Item) => void} onOpen a tile was clicked
 * @property {(view: BagView) => void} onBagView one of the Separate and Combined buttons
 */

/**
 * One header and grid on the page: a bag or bank tab, or all of them in the combined view.
 * @typedef {{ label: string, used: number, total: number, slots: (Item | null)[] }} SlotGroup
 */

const DAY_MS = 24 * 60 * 60 * 1000;

const BANK_MISSING_MESSAGE =
  "Bank not recorded yet. Syndicator updates this when you open the bank.";
const NO_MAIL_MESSAGE = "No mail recorded. Syndicator updates this when you open a mailbox.";

/** @type {[CharacterTab, string][]} */
const TABS = [["bags", "Bags"], ["bank", "Bank"], ["equipped", "Equipped"], ["mail", "Mail"]];

/** @type {[BagView, string][]} */
const VIEWS = [["separate", "Separate"], ["combined", "Combined"]];

/**
 * Replaces what `#character` shows. app.js only calls it for a character that pageToShow found;
 * any other ID empties the page.
 * @param {Snapshot} snapshot
 * @param {string} characterId
 * @param {CharacterTab} tab
 * @param {Settings} settings
 * @param {CharacterActions} actions
 * @param {Date} now for the mail's time left
 */
export function renderCharacter(snapshot, characterId, tab, settings, actions, now) {
  const character = snapshot.characters.find((known) => known.id === characterId);
  if (character === undefined) {
    clearCharacter();
    return;
  }
  /** @type {HTMLElement[]} */
  const children = [...header(snapshot, character), tabStrip(character.id, tab)];
  if (tab === "mail") children.push(mailList(character.mail, actions.onOpen, now));
  else if (tab === "equipped") {
    children.push(
      renderPaperDoll(character, guildName(snapshot, character.guildId), actions.onOpen),
    );
  } else if (tab === "bank" && character.bank === undefined) {
    const missing = element("p", BANK_MISSING_MESSAGE);
    missing.id = "bank-missing";
    children.push(missing);
  } else {
    const groups = tab === "bags"
      ? bagGroups(character.bags, settings.bagView)
      : slotGroups(character.bank ?? [], settings.bagView, "Bank");
    children.push(
      viewButtons(settings.bagView, actions.onBagView),
      ...groups.map((group) => groupSection(group, actions.onOpen)),
    );
  }
  byId("character", HTMLElement).replaceChildren(...children);
}

/** Empties `#character` when there is no data, so nothing from an old file stays on the page. */
export function clearCharacter() {
  byId("character", HTMLElement).replaceChildren();
}

/**
 * @param {Container[]} containers
 * @param {BagView} view "separate" gives one group per container, "combined" one for all
 * @param {string} combinedLabel the combined group's header, e.g. "Bags"
 * @returns {SlotGroup[]} no groups when there are no containers
 */
export function slotGroups(containers, view, combinedLabel) {
  if (view === "separate") return containers.map(({ label, slots }) => group(label, slots));
  if (containers.length === 0) return [];
  return [group(combinedLabel, containers.flatMap((container) => container.slots))];
}

/**
 * How long a mail item has left, like the in-game mailbox. Whole days are rounded down.
 * @param {string | undefined} expiresAt ISO 8601
 * @param {Date} now
 * @returns {string} e.g. "29 days left", or "" when the date is missing or can't be read
 */
export function timeLeft(expiresAt, now) {
  const left = new Date(expiresAt ?? "").getTime() - now.getTime();
  if (Number.isNaN(left)) return "";
  if (left <= 0) return "Expired";
  const days = Math.floor(left / DAY_MS);
  if (days === 0) return "Less than a day left";
  return days === 1 ? "1 day left" : `${days} days left`;
}

/**
 * @param {Snapshot} snapshot
 * @param {string | undefined} guildId the character's guildId, e.g. "Guild Name-Realm"
 * @returns {string} the guild's name; without a matching guild, the ID's part before its last
 *   "-"; "" without an ID
 */
export function guildName(snapshot, guildId) {
  if (guildId === undefined) return "";
  const guild = snapshot.guilds.find((known) => known.id === guildId);
  if (guild !== undefined) return guild.name;
  const dash = guildId.lastIndexOf("-");
  return dash === -1 ? guildId : guildId.slice(0, dash);
}

/**
 * The bags' groups. The keyring always stays its own group, because the game doesn't count it as
 * bag space; so the combined "Bags" header matches the Overview's bag count.
 * @param {Container[]} bags
 * @param {BagView} view
 * @returns {SlotGroup[]}
 */
function bagGroups(bags, view) {
  return [
    ...slotGroups(bags.filter((bag) => bag.id !== KEYRING_ID), view, "Bags"),
    ...slotGroups(bags.filter((bag) => bag.id === KEYRING_ID), "separate", "Keyring"),
  ];
}

/**
 * The name, class · race, guild and gold at the top of the page.
 * @param {Snapshot} snapshot
 * @param {Character} character
 * @returns {HTMLElement[]}
 */
function header(snapshot, character) {
  const name = element("h2", character.name);
  name.className = "name";
  if (character.classToken !== undefined) name.dataset.class = character.classToken;
  /** @type {HTMLElement[]} */
  const lines = [name];
  const description = characterDescription(character);
  if (description !== "") lines.push(withClass(element("p", description), "details"));
  const guild = guildName(snapshot, character.guildId);
  if (guild !== "") lines.push(withClass(element("p", guild), "guild"));
  const gold = withClass(element("p"), "gold");
  gold.append(moneyElement(character.money));
  lines.push(gold);
  return lines;
}

/**
 * @param {string} characterId
 * @param {CharacterTab} active
 * @returns {HTMLElement}
 */
function tabStrip(characterId, active) {
  const nav = element("nav");
  nav.id = "character-tabs";
  nav.setAttribute("aria-label", "Character");
  nav.append(...TABS.map(([tab, text]) => {
    const link = element("a", text);
    link.href = characterHref(characterId, tab);
    if (tab === active) link.setAttribute("aria-current", "page");
    return link;
  }));
  return nav;
}

/**
 * @param {BagView} active
 * @param {(view: BagView) => void} onBagView
 * @returns {HTMLElement}
 */
function viewButtons(active, onBagView) {
  const line = withClass(element("p"), "bag-view");
  line.append(...VIEWS.map(([view, text]) => {
    const button = element("button", text);
    button.type = "button";
    button.dataset.view = view;
    button.setAttribute("aria-pressed", String(view === active));
    button.addEventListener("click", () => {
      onBagView(view);
      // onBagView draws the page again, so the pressed button is a new element. The focus moves
      // to it, so keyboard users stay where they were.
      const pressed = byId("character", HTMLElement)
        .querySelector(`button[data-view="${view}"]`);
      if (pressed instanceof HTMLButtonElement) pressed.focus();
    });
    return button;
  }));
  return line;
}

/**
 * @param {SlotGroup} group
 * @param {(item: Item) => void} onOpen
 * @returns {HTMLElement}
 */
function groupSection(group, onOpen) {
  const section = withClass(element("section"), "group");
  section.append(
    element("h3", `${group.label} ${group.used}/${group.total}`),
    slotGrid(group.slots, onOpen),
  );
  return section;
}

/**
 * @param {Item[]} mail
 * @param {(item: Item) => void} onOpen
 * @param {Date} now
 * @returns {HTMLElement}
 */
function mailList(mail, onOpen, now) {
  if (mail.length === 0) {
    const empty = element("p", NO_MAIL_MESSAGE);
    empty.id = "no-mail";
    return empty;
  }
  const list = element("ul");
  list.id = "mail";
  list.append(...mail.map((item) => {
    const row = withClass(element("li"), "mail-item");
    const name = withClass(element("span", item.name), "item-name");
    if (item.quality !== undefined) name.dataset.quality = String(item.quality);
    row.append(slotElement(item, onOpen), name);
    if (item.count > 1) row.append(withClass(element("span", `×${item.count}`), "mail-count"));
    const left = timeLeft(item.expiresAt, now);
    if (left !== "") row.append(withClass(element("span", left), "time-left"));
    return row;
  }));
  return list;
}

/**
 * @param {string} label
 * @param {(Item | null)[]} slots
 * @returns {SlotGroup}
 */
function group(label, slots) {
  const used = slots.filter((slot) => slot !== null).length;
  return { label, used, total: slots.length, slots };
}

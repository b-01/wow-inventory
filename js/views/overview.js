// The Overview page (spec §6.4): the account's gold and one card per character. overviewModel
// works out what to show and needs no page, so Deno can test it. renderOverview draws it, and
// puts every text from the file in with textContent only.

import { byId, moneyElement } from "../dom.js";
import { KEYRING_ID } from "../syndicator.js";

/** @typedef {import("../types.js").Snapshot} Snapshot */
/** @typedef {import("../types.js").Character} Character */
/** @typedef {import("../types.js").Container} Container */
/** @typedef {import("../settings.js").Settings} Settings */
/** @typedef {import("../router.js").Sort} Sort */

/** @typedef {{ used: number, total: number }} SlotCount */

/**
 * @typedef {object} CharacterRow
 * @property {string} id
 * @property {string} name
 * @property {string} [classToken] e.g. "DRUID", picks the class colour
 * @property {string} description class name and race joined by " · ", "" when both are missing
 * @property {string} [faction]
 * @property {boolean} hidden
 * @property {number} money copper
 * @property {SlotCount} bags without the keyring, which the game doesn't count as bag space
 * @property {SlotCount | null} bank null when the bank was never recorded
 */

/**
 * @typedef {object} OverviewModel
 * @property {number} total copper of the characters shown, plus guild gold if the setting is on
 * @property {boolean} includesGuildGold
 * @property {CharacterRow[]} characters
 * @property {{ id: string, name: string, money: number }[]} guilds in the file's order
 */

/**
 * @param {Snapshot} snapshot
 * @param {Settings} settings
 * @param {Sort} sort "gold" is richest first, ties by name
 * @returns {OverviewModel}
 */
export function overviewModel(snapshot, settings, sort) {
  const characters = snapshot.characters
    .filter((character) => settings.showHidden || !character.hidden)
    .map(toRow)
    .sort((a, b) => {
      const byName = a.name.localeCompare(b.name, "en");
      return sort === "gold" ? b.money - a.money || byName : byName;
    });
  const guilds = snapshot.guilds.map(({ id, name, money }) => ({ id, name, money }));

  let total = characters.reduce((sum, row) => sum + row.money, 0);
  if (settings.includeGuildGold) total += guilds.reduce((sum, guild) => sum + guild.money, 0);

  return { total, includesGuildGold: settings.includeGuildGold, characters, guilds };
}

const EMPTY_MESSAGE =
  "No characters to show. Characters hidden in Syndicator appear when you turn them on in Settings.";

/**
 * Replaces what `#overview` shows.
 * @param {OverviewModel} model
 * @param {Sort} sort marks the active sort link
 */
export function renderOverview(model, sort) {
  const label = element(
    "p",
    model.includesGuildGold ? "Account total, with guild gold" : "Account total",
  );
  label.id = "total-label";
  const total = element("p");
  total.id = "account-total";
  total.className = "big";
  total.append(moneyElement(model.total));

  const sortLine = element("p", "Sort by ");
  sortLine.id = "sort";
  sortLine.append(
    sortLink("#/", "gold", sort === "gold"),
    " · ",
    sortLink("#/?sort=name", "name", sort === "name"),
  );

  const list = element("ul");
  list.id = "characters";
  list.append(...model.characters.map(characterCard));

  /** @type {HTMLElement[]} */
  const children = [element("h2", "Overview"), label, total, sortLine, list];
  if (model.characters.length === 0) {
    const empty = element("p", EMPTY_MESSAGE);
    empty.id = "no-characters";
    children.push(empty);
  }
  if (model.guilds.length > 0) children.push(guildList(model.guilds));
  byId("overview", HTMLElement).replaceChildren(...children);
}

/** Empties `#overview` when there is no data, so nothing from an old file stays on the page. */
export function clearOverview() {
  byId("overview", HTMLElement).replaceChildren(element("h2", "Overview"));
}

/**
 * @param {string} href
 * @param {string} text
 * @param {boolean} active
 * @returns {HTMLAnchorElement}
 */
function sortLink(href, text, active) {
  const link = element("a", text);
  link.href = href;
  if (active) link.setAttribute("aria-current", "true");
  return link;
}

/**
 * @param {CharacterRow} row
 * @returns {HTMLLIElement}
 */
function characterCard(row) {
  const card = element("li");
  card.className = "character";

  const name = element("h3", row.name);
  name.className = "name";
  if (row.classToken !== undefined) name.dataset.class = row.classToken;
  card.append(name);

  if (row.description !== "") card.append(withClass(element("p", row.description), "details"));
  if (row.faction !== undefined) {
    const faction = withClass(element("span", row.faction), "faction");
    faction.dataset.faction = row.faction;
    card.append(faction);
  }
  if (row.hidden) card.append(withClass(element("span", "Hidden in Syndicator"), "hidden-tag"));

  const gold = withClass(element("p"), "gold");
  gold.append(moneyElement(row.money));
  const bank = row.bank === null ? "Bank not recorded" : `Bank ${row.bank.used}/${row.bank.total}`;
  card.append(
    gold,
    withClass(element("p", `Bags ${row.bags.used}/${row.bags.total}`), "bags"),
    withClass(element("p", bank), "bank"),
  );
  return card;
}

/**
 * @param {OverviewModel["guilds"]} guilds
 * @returns {HTMLElement}
 */
function guildList(guilds) {
  const section = element("section");
  section.id = "guilds";
  const list = element("ul");
  list.append(...guilds.map((guild) => {
    const item = withClass(element("li"), "guild");
    item.append(
      withClass(element("span", guild.name), "guild-name"),
      " ",
      moneyElement(guild.money),
    );
    return item;
  }));
  section.append(element("h3", "Guild bank gold"), list);
  return section;
}

/**
 * @template {keyof HTMLElementTagNameMap} K
 * @param {K} tag
 * @param {string} [text] set with textContent, so it never turns into HTML
 * @returns {HTMLElementTagNameMap[K]}
 */
function element(tag, text) {
  const created = document.createElement(tag);
  if (text !== undefined) created.textContent = text;
  return created;
}

/**
 * @template {HTMLElement} T
 * @param {T} target
 * @param {string} className
 * @returns {T}
 */
function withClass(target, className) {
  target.className = className;
  return target;
}

/**
 * @param {Character} character
 * @returns {CharacterRow}
 */
function toRow(character) {
  /** @type {CharacterRow} */
  const row = {
    id: character.id,
    name: character.name,
    description: [character.className, character.race].filter(Boolean).join(" · "),
    hidden: character.hidden,
    money: character.money,
    bags: countSlots(character.bags.filter((bag) => bag.id !== KEYRING_ID)),
    bank: character.bank === undefined ? null : countSlots(character.bank),
  };
  if (character.classToken !== undefined) row.classToken = character.classToken;
  if (character.faction !== undefined) row.faction = character.faction;
  return row;
}

/**
 * @param {Container[]} containers
 * @returns {SlotCount}
 */
function countSlots(containers) {
  const slots = containers.flatMap((container) => container.slots);
  return { used: slots.filter((slot) => slot !== null).length, total: slots.length };
}

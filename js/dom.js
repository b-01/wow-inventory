// Small helpers for working with the page.

import { formatMoneyPart, moneyParts } from "./money.js";

/**
 * Finds an element by ID and checks its type, so a renamed or missing element fails right away
 * with a clear message instead of somewhere later.
 * @template {HTMLElement} T
 * @param {string} id
 * @param {new () => T} type e.g. HTMLButtonElement
 * @returns {T}
 */
export function byId(id, type) {
  const element = document.getElementById(id);
  if (!(element instanceof type)) throw new Error(`#${id} is missing or isn't a ${type.name}`);
  return element;
}

/**
 * True with `?debug=1` in the address. Only then does the debug panel show, with the keys of the
 * file the import didn't recognise, and an import stays on the Import screen so the panel can be
 * read.
 * @returns {boolean}
 */
export function isDebugMode() {
  return new URLSearchParams(location.search).get("debug") === "1";
}

/**
 * Builds money for the page: one `<span class="coin" data-unit="g|s|c">` per part, so CSS can give
 * each coin its colour. The text equals formatMoney(copper).
 * @param {number} copper
 * @returns {HTMLSpanElement}
 */
export function moneyElement(copper) {
  const money = document.createElement("span");
  money.className = "money";
  moneyParts(copper).forEach((part, index) => {
    if (index > 0) money.append(" ");
    const coin = document.createElement("span");
    coin.className = "coin";
    coin.dataset.unit = part.unit;
    coin.textContent = formatMoneyPart(part);
    money.append(coin);
  });
  return money;
}

/**
 * @template {keyof HTMLElementTagNameMap} K
 * @param {K} tag
 * @param {string} [text] set with textContent, so it never turns into HTML
 * @returns {HTMLElementTagNameMap[K]}
 */
export function element(tag, text) {
  const created = document.createElement(tag);
  if (text !== undefined) created.textContent = text;
  return created;
}

/**
 * @template {HTMLElement} T
 * @param {T} target
 * @param {string} className
 * @returns {T} the same element, so it can be used inline
 */
export function withClass(target, className) {
  target.className = className;
  return target;
}

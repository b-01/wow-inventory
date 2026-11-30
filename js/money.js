// Money in WoW is stored as whole copper. 100 copper = 1 silver, 100 silver = 1 gold.

/** @typedef {{ value: number, unit: "g" | "s" | "c" }} MoneyPart */

/**
 * Splits copper into gold, silver and copper parts, leaving out the parts that are zero.
 * A balance of 0 gives a single `0c` part so there is always something to show.
 * @param {number} copper
 * @returns {MoneyPart[]}
 */
export function moneyParts(copper) {
  const gold = Math.floor(copper / 10000);
  const silver = Math.floor(copper / 100) % 100;
  const rest = copper % 100;
  /** @type {MoneyPart[]} */
  const parts = [];
  if (gold > 0) parts.push({ value: gold, unit: "g" });
  if (silver > 0) parts.push({ value: silver, unit: "s" });
  if (rest > 0 || parts.length === 0) parts.push({ value: rest, unit: "c" });
  return parts;
}

/**
 * Formats copper as text like `1,234g 56s 78c`.
 * The thousands separator is always a comma, whatever the browser's language, so the
 * money looks the same in every browser.
 * @param {number} copper
 * @returns {string}
 */
export function formatMoney(copper) {
  return moneyParts(copper).map(formatMoneyPart).join(" ");
}

/**
 * Formats one part, e.g. `1,234g`.
 * @param {MoneyPart} part
 * @returns {string}
 */
export function formatMoneyPart(part) {
  return `${groupThousands(part.value)}${part.unit}`;
}

/**
 * @param {number} n
 * @returns {string}
 */
function groupThousands(n) {
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

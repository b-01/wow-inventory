// Makes the committed test fixture from a real Syndicator.lua. It swaps character names,
// guild names, realms and crafter IDs for fake ones and leaves every other byte alone, so the
// fixture keeps the real file's CRLF line breaks and blank first line.
//
// Run it with `deno task fixture`: reads .local/Syndicator.lua (git-ignored; put your own file
// there), writes tests/fixtures/sample-anon.lua.

import { parseLua } from "../js/lua-parser.js";

/** @typedef {import("../js/lua-parser.js").LuaValue} LuaValue */
/** @typedef {import("../js/lua-parser.js").LuaTable} LuaTable */

const SOURCE = ".local/Syndicator.lua";
const TARGET_DIR = "tests/fixtures";
const TARGET = `${TARGET_DIR}/sample-anon.lua`;

// Fake names have two words, so the fixture still covers names with spaces.
const CHARACTER_WORDS = ["Alpha", "Bravo", "Charlie", "Delta", "Echo"];
const GUILD_WORDS = ["One", "Two", "Three", "Four", "Five"];
const CRAFTER_ID = /Player-\d+-[0-9A-Fa-f]+/g;
const FAKE_CRAFTER_ID = "Player-0000-00000000";

/**
 * Replaces the personal data in the text of a Syndicator.lua file.
 * Names and guild names are replaced as plain text, longest first. Realms are only replaced
 * where they appear as `"<realm>"` or `-<realm>"`, so item text is never touched.
 * Throws if any real name, guild name or realm is still in the result.
 * @param {string} luaText
 * @returns {string}
 */
export function anonymise(luaText) {
  const { names, guilds, realms } = collectPersonalData(luaText);

  /** @type {[string, string][]} */
  const plainText = [
    ...names.map((name, i) => /** @type {[string, string]} */ ([name, fakeCharacterName(i)])),
    ...guilds.map((guild, i) => /** @type {[string, string]} */ ([guild, fakeGuildName(i)])),
  ];
  plainText.sort((a, b) => b[0].length - a[0].length);

  let out = luaText;
  for (const [real, fake] of plainText) out = out.replaceAll(real, fake);
  realms.forEach((realm, i) => {
    const fake = i === 0 ? "Testrealm" : `Testrealm ${i + 1}`;
    out = out.replaceAll(`"${realm}"`, `"${fake}"`).replaceAll(`-${realm}"`, `-${fake}"`);
  });
  out = out.replace(CRAFTER_ID, FAKE_CRAFTER_ID);

  const leftovers = [
    ...names,
    ...guilds,
    ...realms.flatMap((realm) => [`"${realm}"`, `-${realm}"`]),
  ].filter((text) => out.includes(text));
  if (leftovers.length > 0) {
    throw new Error(`anonymise: ${leftovers.join(", ")} still in the output`);
  }
  return out;
}

/** @param {number} i */
function fakeCharacterName(i) {
  return `${CHARACTER_WORDS[i] ?? `Char${i + 1}`} Test`;
}

/** @param {number} i */
function fakeGuildName(i) {
  return `Guild ${GUILD_WORDS[i] ?? i + 1}`;
}

/**
 * Finds the real names in the file. Reads both the "Name-Realm" keys and the details inside,
 * so a name is found even if only one of the two has it.
 * @param {string} luaText
 * @returns {{ names: string[], guilds: string[], realms: string[] }} each sorted
 */
function collectPersonalData(luaText) {
  const data = asTable(parseLua(luaText).SYNDICATOR_DATA);
  /** @type {Set<string>} */
  const names = new Set();
  /** @type {Set<string>} */
  const guilds = new Set();
  /** @type {Set<string>} */
  const realms = new Set();

  for (const [key, value] of Object.entries(asTable(data.Characters))) {
    const details = asTable(asTable(value).details);
    addKey(names, realms, key);
    addString(names, details.character);
    addString(realms, details.realm);
    if (typeof details.guild === "string") addKey(guilds, realms, details.guild);
  }
  for (const [key, value] of Object.entries(asTable(data.Guilds))) {
    const details = asTable(asTable(value).details);
    addKey(guilds, realms, key);
    addString(guilds, details.guild);
    addString(realms, details.realm);
  }
  return { names: [...names].sort(), guilds: [...guilds].sort(), realms: [...realms].sort() };
}

/**
 * Adds both halves of a "Name-Realm" key. The split is at the last dash.
 * @param {Set<string>} nameSet
 * @param {Set<string>} realmSet
 * @param {string} key
 */
function addKey(nameSet, realmSet, key) {
  const dash = key.lastIndexOf("-");
  if (dash < 0) {
    addString(nameSet, key);
    return;
  }
  addString(nameSet, key.slice(0, dash));
  addString(realmSet, key.slice(dash + 1));
}

/**
 * @param {Set<string>} set
 * @param {LuaValue | undefined} value
 */
function addString(set, value) {
  if (typeof value === "string" && value !== "") set.add(value);
}

/**
 * @param {LuaValue | undefined} value
 * @returns {LuaTable}
 */
function asTable(value) {
  return typeof value === "object" && value !== null ? value : {};
}

if (import.meta.main) {
  const text = await Deno.readTextFile(SOURCE);
  await Deno.mkdir(TARGET_DIR, { recursive: true });
  await Deno.writeTextFile(TARGET, anonymise(text));
  console.log(`Wrote ${TARGET}`);
}

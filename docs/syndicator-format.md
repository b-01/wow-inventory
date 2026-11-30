# Syndicator's save file (WoW: Forever)

How the Syndicator addon lays out its SavedVariables file, `Syndicator.lua`, in WoW: Forever. This
was worked out from a real file with 4 characters and 1 guild, Syndicator data version 2
(`SYNDICATOR_DATA.Version = 2`). The names in the examples are made up.

The site reads this file in `js/syndicator.js`. That is the only code that knows this layout, so
when Syndicator changes its format, that file is the one to fix. Open the site with `?debug=1` in
the address to see which keys of your file the site didn't recognise.

## Top level

The file holds three global assignments:

| Name                   | Use                                                                                                 |
| ---------------------- | --------------------------------------------------------------------------------------------------- |
| `SYNDICATOR_CONFIG`    | The addon's settings. The site ignores it.                                                          |
| `SYNDICATOR_DATA`      | Everything the site shows.                                                                          |
| `SYNDICATOR_SUMMARIES` | Item totals Syndicator counted per character. The site ignores it and counts the real slots itself. |

`SYNDICATOR_DATA` has `Version`, `Characters`, `Guilds` and `Warband`.

## Characters

`Characters` is keyed by `"<Name>-<Realm>"`, for example `"Alpha Test-Testrealm"`. Names can contain
spaces.

### `details`

| Key                        | Example                             | Notes                                                                                                         |
| -------------------------- | ----------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `character`                | `"Alpha Test"`                      | the name to show                                                                                              |
| `realm`, `realmNormalized` | `"Testrealm"`                       |                                                                                                               |
| `class`                    | `11`                                | numeric class ID                                                                                              |
| `className`                | `"DRUID"`                           | the class **token**, not a name to show. It picks the class colour; the shown name is the token in title case |
| `race`                     | `"NightElf"`                        | the race **token** without spaces. The shown name splits it at capitals ("Night Elf")                         |
| `faction`                  | `"Alliance"`                        |                                                                                                               |
| `sex`                      | `2`                                 | not used                                                                                                      |
| `guild`                    | `"Guild One-Testrealm"`             | **optional**, only there when the character is in a guild; matches a key in `Guilds`                          |
| `show`                     | `{ gold = true, inventory = true }` | Syndicator's show and hide switches per character. There is **no** `hidden` key                               |

**The character's level isn't stored**, so the site doesn't show it.

### `money`

Whole copper.

### `bags`: always 7 containers

| Lua index | Meaning     | Size                                     |
| --------- | ----------- | ---------------------------------------- |
| 1         | Backpack    | 20                                       |
| 2–5       | Bag 1–4     | the bag's size, `0` when no bag is there |
| 6         | Reagent bag | the bag's size, `0` when none            |
| 7         | **Keyring** | 4 for every character                    |

Each container is a list of slots. An empty slot is `{}`. The game doesn't count the keyring as bag
space.

### `containerInfo`

The bags themselves as items (what sits in the bag slots), not what is in them. The site ignores it.

| Key                | Meaning                                                                       |
| ------------------ | ----------------------------------------------------------------------------- |
| `bags[1..5]`       | the bags in bag slots 1–4 and the reagent bag slot (`{}` = no bag)            |
| `characterBank[i]` | the bag that makes bank tab `i`. Tab 1 is the built-in bank and has `{}` here |
| `warbandBank`      | always `{}` in Forever                                                        |

### Bank: `bankTabs`, not bank bags

The old `bank` key is `{}` for every character. The bank is in `bankTabs`:

```lua
bankTabs = {
  { name = "Tab 1", iconTexture = 134400, depositFlags = 0, slots = { <48 slots> } },
  { name = "Tab 2", iconTexture = 134400, depositFlags = 0, slots = { <10 slots> } },
}
```

- Tab 1 is the built-in bank, with 48 slots.
- Each later tab is a bank bag, and has as many slots as that bag. A 10-slot bag gives a 10-slot
  tab.
- `bankTabs = {}` means the bank was never opened while Syndicator was running. The site says the
  bank isn't recorded yet, instead of showing an empty bank.

### `equipped`: 31 entries, shifted by one

The item in WoW inventory slot `n` is at Lua index `n + 1`. Index 1 is unused, and indices 20–31
were empty for every character.

| Slot ID | Slot     | Slot ID | Slot      |
| ------- | -------- | ------- | --------- |
| 1       | Head     | 11      | Ring 1    |
| 2       | Neck     | 12      | Ring 2    |
| 3       | Shoulder | 13      | Trinket 1 |
| 4       | Shirt    | 14      | Trinket 2 |
| 5       | Chest    | 15      | Back      |
| 6       | Waist    | 16      | Main Hand |
| 7       | Legs     | 17      | Off Hand  |
| 8       | Feet     | 18      | Ranged    |
| 9       | Wrist    | 19      | Tabard    |
| 10      | Hands    |         |           |

Forever has a Ranged slot, for wands, idols and throwing weapons.

### `mail`

A plain list of item records with one more field, `expirationTime` (Unix seconds). **The sender
isn't stored.**

### Character keys the site ignores

`auctions`, `currencies`, `currencyByHeader`, `void`, `containerInfo`, and `bank` (always empty, see
above).

## Item record

```lua
{
  itemID = 6948, itemCount = 1, quality = 1, iconTexture = 134414,
  isBound = true, hasLoot = false,
  itemLink = "|cnIQ1:|Hitem:6948::::::::42:1484::75:::::::|h[Hearthstone]|h|r",
}
```

- `hasLoot` is missing on some records. The site treats every field as optional.
- Mail records add `expirationTime`. Auction records add `auctionID` and `expirationTime`.
- **Item links have a new colour format:** `|cnIQ<quality>:` instead of `|cffRRGGBB`. Every record
  seen has a `quality` field, so the site uses that, and reads `|cnIQ(\d):` from the link only when
  the field is missing.
- The name is in the link: `/\|h\[(.+?)\]\|h/`. The item ID is `itemID`, or `/\|Hitem:(\d+)/` in the
  link when that is missing. A link can have no name when the game hadn't loaded the item yet when
  it wrote the file; the site then shows "Item #<id>" until Wowhead gives it the name.
- Crafted items carry the crafter's ID in the link:
  `...::::::::Player-0000-00000000:|h[Copper Chain Boots]...`. Real files have a real ID there.
- Forever has its own item IDs, mostly between 220000 and 260000 (for example 252455). Wowhead only
  knows them with `dataEnv=16`.

## Guilds

Keyed by `"<Guild name>-<Realm>"`.

```lua
["Guild One-Testrealm"] = {
  details = { guild = "Guild One", realm = "Testrealm", faction = "Alliance",
              show = { gold = false, inventory = true }, visited = false },
  money = 0,
  bank = {},
}
```

In the file this was worked out from, the guild bank was never opened (`visited = false` and
`bank = {}`), so the layout of a guild bank tab is still unknown. The site assumes it is the same as
a character's `bankTabs` (a list of `{ name, iconTexture, slots }`). It has no guild bank page yet,
but the search and the item sheet count guild bank items when the file has them.

## Warband

`Warband = { { bank = {}, details = { gold = true, inventory = true }, money = 0 } }`. Always empty
in Forever. The site ignores it.

## Personal data in the file

Character names (the keys and `details.character`), guild names (the keys and `details.guild`),
realm names, and crafter IDs (`Player-<server>-<hex>`) inside item links.
`tools/anonymise-fixture.js` replaces all of these with made-up ones to make the test fixture,
`tests/fixtures/sample-anon.lua`.

# World of Warcraft Forever Account Inventory

A website that shows the bags, bank, equipped gear, mail and gold of all your WoW: Forever
characters in one place. It reads the save file of the Syndicator addon, so you don't need any extra
addon or tool.

**Status:** usable. Open it at https://b-01.github.io/wow-inventory/

## Your data stays in your browser

You import the file in your browser and the data is kept there. Nothing is uploaded anywhere. This
repository holds only code, never anyone's inventory.

After an import, the site asks the browser to keep the data. Firefox asks you about that; say yes,
or Firefox may delete the data when the disk gets full.

## How to use it

1. In WoW, log out or type `/reload`, so WoW writes the file.
2. On your PC, open the site and import `Syndicator.lua`: drop it on the page, pick it with "Choose
   file", or paste its text.
3. To see your inventory on your phone, click "Export snapshot" on the PC. That saves a `.json`
   file. Send it to your phone, open the site there and import the `.json` file.

Import again whenever you want newer data. The new import replaces the old one.

## Wowhead

Item icons, the names of items the file leaves unnamed, and the tooltips on a PC come from
[Wowhead](https://www.wowhead.com/forever). For that, your browser sends Wowhead the item IDs of the
items it shows. To turn this off, untick "Load icons and tooltips from Wowhead" in Settings. The
items then show their initials instead of an icon.

## On an iPhone

Safari may delete the site's data when you haven't opened the site for about 7 days. If your
inventory is gone, import the `.json` file again.

## Where the file is

On Windows, by default:

```
C:\Program Files (x86)\World of Warcraft\_forever_\WTF\Account\<ACCOUNTNAME>\SavedVariables\Syndicator.lua
```

WoW only writes this file when you log out or type `/reload`. Do one of those before you import.

## Development

You need Python 3, [uv](https://docs.astral.sh/uv/) and [Deno](https://deno.com).

- Run the site: `python -m http.server 8000`, then open http://localhost:8000
- Once, to get the browser for the end-to-end tests: `uv run playwright install chromium`
- Run all checks and tests: `deno task check`

How Syndicator lays out its save file, and which parts the site reads:
[docs/syndicator-format.md](docs/syndicator-format.md).

Not affiliated with Blizzard Entertainment or Wowhead. License: GPL-3.0.

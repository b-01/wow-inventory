# World of Warcraft Forever Account Inventory

A website that shows the bags, bank, equipped gear, mail and gold of all your WoW: Forever
characters in one place. It reads the save file of the Syndicator addon, so you don't need any extra
addon or tool.

**Status:** work in progress, not usable yet.

## Your data stays in your browser

You import the file in your browser and the data is kept there. Nothing is uploaded anywhere. This
repository holds only code, never anyone's inventory.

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

Not affiliated with Blizzard Entertainment or Wowhead. License: GPL-3.0.

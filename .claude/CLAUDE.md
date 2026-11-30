# Forever Inventory Viewer

## Layout

```
/
├── AGENTS.md            points other agent tools to this file
├── README.md            short intro for people
├── LICENSE              GPL-3.0
├── deno.json            Deno tasks and lint, format and type-check settings
├── deno.lock            pinned versions of the Deno test libraries
├── pyproject.toml       Python dev tools for the e2e tests (pytest, Playwright, ruff, mypy)
├── uv.lock              pinned versions of those Python tools
├── index.html           the page
├── css/
│   └── style.css
├── js/                  the site's ES modules (loaded by the browser as they are)
│   ├── app.js           start-up: loads snapshot and settings, draws the header, shows the page
│   │                    the address asks for, wires the page
│   ├── dom.js           byId(), isDebugMode(), moneyElement(), element(), withClass()
│   ├── router.js        the address after # → which page to show, and its title
│   ├── settings.js      the settings and how stored settings are checked
│   ├── import-export.js text → snapshot, export file names, the import screen
│   ├── snapshot.js      checks a snapshot's shape, builds the one-line summary
│   ├── storage.js       the only code that touches localStorage, and asks the browser to keep it;
│   │                    never throws
│   ├── lua-parser.js    SavedVariables text → plain JS objects (no eval)
│   ├── syndicator.js    Syndicator's data → Snapshot; every Syndicator-specific mapping
│   ├── types.js         JSDoc types of the Snapshot, no code
│   ├── money.js         copper → "1,234g 56s 78c"
│   ├── items.js         quality names, the name of an unnamed item, and the initials a tile shows
│   ├── search.js        where an item is, and the account-wide search
│   ├── wowhead.js       Wowhead's addresses, item data, the request queue, names and the stats
│   │                    read from its tooltip; the only place that knows Wowhead
│   └── views/
│       ├── overview.js  what the Overview shows, and drawing it
│       ├── character.js a character's bags, bank, equipped items and mail, and drawing them
│       ├── paperdoll.js the Equipped tab: which item goes in which of the 19 slots, and the doll
│       ├── slots.js     slot tiles and slot grids
│       ├── item-sheet.js  the dialog that shows an item's stats and where it is
│       └── search-view.js the search page: status line, chips, sort and grouped results
├── docs/
│   └── syndicator-format.md  how Syndicator lays out its save file in Forever
├── tests/
│   ├── unit/            Deno tests, one file per module
│   ├── integration/     Deno tests that run the fixture through the whole import
│   ├── e2e/             Python Playwright tests in headless Chromium against the served repo,
│   │                    with Wowhead blocked; test_wowhead_live.py uses the real Wowhead
│   └── fixtures/
│       ├── sample-anon.lua   anonymised copy of b01's real file, made by tools/
│       └── wowhead/     real answers saved from Wowhead, replayed by the e2e tests
├── tools/
│   ├── anonymise-fixture.js  dev only: makes tests/fixtures/sample-anon.lua
│   └── update-pages.sh       dev only: puts the site files of main on branch gh-pages
├── .local/              git-ignored: b01's real Syndicator.lua
└── .claude/
    └── CLAUDE.md        this file. Everything else in .claude/ is git-ignored local notes.
```

The guild bank page isn't built yet. It waits for a real file with guild bank data, because the
layout of a guild bank tab is still unknown. It would go in `js/views/guild.js`.

## What this is

A static website on GitHub Pages that shows the bags, bank, gear, mail and gold of every WoW:
Forever character. It reads the save file of the Syndicator addon, which the owner imports in
the browser. Nothing is uploaded.

Read `docs/syndicator-format.md` before changing how the file is read.

## Rules

- The site is plain HTML, CSS and JavaScript ES modules. No framework, no build step, no npm.
  Imports are relative and end in `.js`. Deno and uv are only used for development.
- Never use `eval`, `new Function`, or `innerHTML` with data that isn't escaped.
- Never commit `.local/Syndicator.lua`, or anything with real character names, guild names,
  realm names or crafter IDs (`Player-<server>-<hex>`) in it. Test data must be anonymised.
- Everything that knows how Syndicator lays out its file (container IDs, the slot offset, key
  names) lives in `js/syndicator.js` and nowhere else.
- Money is always whole copper.
- Every exported function and type gets JSDoc types. `deno check` runs with `checkJs` and
  `strict`.
- The import's error messages are fixed texts, in plain language and without stack traces:
  "This doesn't look like Syndicator's file (no SYNDICATOR_DATA found).", "Couldn't read the
  file at line X: <reason>." and "The file has no characters. Log in to each character once
  with Syndicator enabled."
- Python test code: ruff format and lint, mypy strict.
- Docs written by AI go under `.claude/<subfolder>/` and are not committed unless b01 asks.
  This file is the exception, and so is `docs/`, which holds docs for people reading the repo.
- Everything committed (comments, test names, docs) must make sense to someone who only has the
  repo. Write the fact or the reason itself. Never point to notes that aren't in git: no section
  numbers like "§6.1", no "see the plan", no phase numbers, no paths into `.claude/` other than
  this file.

## Commands

- `python -m http.server 8000`, then open `http://localhost:8000`: run the site locally. ES
  modules don't load from `file://`.
- `deno fmt`: fix formatting.
- `deno task check`: format check, lint, type check, all Deno tests and then `deno task e2e`.
  Must pass before every commit.
- `deno task e2e`: ruff, mypy and the Playwright tests in `tests/e2e/`.
- `deno task live`: e2e tests against the real Wowhead; needs the network; not part of
  `deno task check`.
- `uv run ruff format tests/e2e`: fix Python formatting.
- `uv run playwright install chromium`: first time only, downloads the browser.
- `deno task test`: tests only. It runs with `--unstable-unsafe-proto` so that `obj["__proto__"]`
  behaves as it does in a browser. Without it, the `__proto__` tests can't fail.
- `tools/update-pages.sh`: update the test site from local `main` and push `gh-pages`. GitHub
  Pages serves branch `gh-pages`, which holds only what the site needs to run: `index.html`,
  `css/`, `js/` without `types.js`, and `.nojekyll`. Never merge `main` into `gh-pages`: that
  brings every other file back. Only when b01 asks.
- `deno task fixture`: rebuild `tests/fixtures/sample-anon.lua` from `.local/Syndicator.lua`.
  Before committing it, check that no real name, guild, realm or crafter ID is left in it.

## Workflow

- Work in phases, one at a time. b01 reviews and approves each phase before the next one starts.
- One branch per phase. Don't push unless b01 asks.

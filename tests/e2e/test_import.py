"""The import screen: file picker, drop, paste, errors, the debug panel and the copy button."""

import json
import math
import re
from datetime import UTC, datetime
from pathlib import Path

from conftest import FIXTURE, FIXTURE_SUMMARY, fixture_text
from playwright.sync_api import Page, expect

FILE_PATH = (
    r"C:\Program Files (x86)\World of Warcraft\_forever_\WTF\Account\<ACCOUNTNAME>"
    r"\SavedVariables\Syndicator.lua"
)
NO_STORAGE_TEXT = (
    "This browser doesn't let the site save data. "
    "Imports still work, but are gone when you close the page."
)


def paste_and_import(page: Page, text: str) -> None:
    """Pastes the text the way a person does, through the clipboard, and clicks Import.

    page.fill() would be simpler, but Chromium takes about 47 seconds to type the 83 KB fixture
    into a text box that way. A real paste takes well under a second.
    """
    page.context.grant_permissions(["clipboard-read", "clipboard-write"])
    page.evaluate("text => navigator.clipboard.writeText(text)", text)
    page.fill("#paste", "")
    page.focus("#paste")
    page.keyboard.press("ControlOrMeta+V")
    page.click("#import-paste")


def test_empty_page_shows_the_import_screen(page: Page) -> None:
    page.goto("/")
    expect(page.locator("#import")).to_be_visible()
    expect(page.locator("#imported-at")).to_be_hidden()
    expect(page.locator("#summary")).to_be_hidden()
    expect(page.locator("#notice")).to_have_text("")


def test_import_by_file_picker_shows_the_summary_and_survives_a_reload(page: Page) -> None:
    page.clock.set_fixed_time(datetime(2026, 11, 29, 10, 0, tzinfo=UTC))
    page.goto("/")
    page.set_input_files("#file-input", FIXTURE)
    expect(page.locator("#summary")).to_have_text(FIXTURE_SUMMARY)
    imported = re.compile(r"^Imported: Nov 29, 2026, 10:00\sAM$")
    expect(page.locator("#imported-at")).to_have_text(imported)
    expect(page.locator("#file-saved-at")).to_be_visible()
    expect(page.locator("#file-saved-at")).to_have_text(re.compile(r"^File saved by WoW: "))

    page.reload()
    expect(page.locator("#summary")).to_have_text(FIXTURE_SUMMARY)
    expect(page.locator("#imported-at")).to_have_text(imported)


def test_import_by_paste(page: Page) -> None:
    page.goto("/")
    paste_and_import(page, fixture_text())
    expect(page.locator("#summary")).to_have_text(FIXTURE_SUMMARY)
    expect(page.locator("#file-saved-at")).to_be_hidden()


def test_import_by_dropping_a_file(page: Page) -> None:
    page.goto("/")
    data_transfer = page.evaluate_handle(
        """text => {
            const data = new DataTransfer();
            data.items.add(new File([text], "Syndicator.lua"));
            return data;
        }""",
        fixture_text(),
    )
    page.dispatch_event("#drop-zone", "drop", {"dataTransfer": data_transfer})
    expect(page.locator("#summary")).to_have_text(FIXTURE_SUMMARY)


def test_a_failed_import_keeps_the_data_and_shows_the_error_as_text(page: Page) -> None:
    page.goto("/")
    page.set_input_files("#file-input", FIXTURE)
    expect(page.locator("#summary")).to_have_text(FIXTURE_SUMMARY)

    paste_and_import(page, "SYNDICATOR_DATA = <b>x</b>")
    status = page.locator("#status")
    expect(status).to_have_text('Couldn\'t read the file at line 1: unexpected character "<".')
    expect(page.locator("#status b")).to_have_count(0)
    expect(page.locator("#summary")).to_have_text(FIXTURE_SUMMARY)
    saved_characters = page.evaluate(
        'JSON.parse(localStorage.getItem("fiv.snapshot.v1")).characters.length'
    )
    assert saved_characters == 4

    paste_and_import(page, "SYNDICATOR_CONFIG = {}")
    expect(status).to_have_text(
        "This doesn't look like Syndicator's file (no SYNDICATOR_DATA found)."
    )


def test_debug_panel_lists_unknown_keys(page: Page) -> None:
    lua = 'SYNDICATOR_DATA = { Characters = { ["A-R"] = { newThing = 1 } } }'
    summary = "1 character · 0 guilds · 0 item stacks · 0c"

    page.goto("/?debug=1")
    paste_and_import(page, lua)
    expect(page.locator("#summary")).to_have_text(summary)
    expect(page.locator("#debug")).to_be_visible()
    expect(page.locator("#unknown-keys li")).to_have_text(["Character A-R: newThing"])

    # Different money, so the summary shows when this second import is done.
    page.goto("/")
    paste_and_import(page, lua.replace("newThing = 1", "newThing = 1, money = 100"))
    expect(page.locator("#summary")).to_have_text(summary.replace("0c", "1s"))
    expect(page.locator("#debug")).to_be_hidden()


def test_text_from_the_file_stays_text(page: Page) -> None:
    """Key names and dates come straight from the file and must never turn into HTML."""
    page.goto("/?debug=1")
    paste_and_import(page, 'SYNDICATOR_DATA = { Characters = { ["A-R"] = { ["<b>k</b>"] = 1 } } }')
    expect(page.locator("#unknown-keys li")).to_have_text(["Character A-R: <b>k</b>"])
    expect(page.locator("#unknown-keys b")).to_have_count(0)

    snapshot = {
        "format": "fiv-snapshot",
        "schemaVersion": 1,
        "importedAt": "<b>x</b>",
        "characters": [],
        "guilds": [],
    }
    paste_and_import(page, json.dumps(snapshot))
    expect(page.locator("#imported-at")).to_have_text("Imported: <b>x</b>")
    expect(page.locator("#imported-at b")).to_have_count(0)


def test_a_10_mb_file_imports_within_3_seconds(page: Page, tmp_path: Path) -> None:
    data = FIXTURE.read_bytes()
    big = tmp_path / "big.lua"
    big.write_bytes(data * math.ceil(10_000_000 / len(data)))
    page.goto("/")
    page.set_input_files("#file-input", big)
    expect(page.locator("#summary")).to_have_text(FIXTURE_SUMMARY, timeout=3000)


def test_copy_button_copies_the_file_path(page: Page) -> None:
    page.context.grant_permissions(["clipboard-read", "clipboard-write"])
    page.goto("/")
    page.click("#copy-path")
    expect(page.locator("#copy-path")).to_have_text("Copied")
    assert page.evaluate("navigator.clipboard.readText()") == FILE_PATH


def test_without_storage_imports_still_work(page: Page) -> None:
    page.add_init_script(
        """Object.defineProperty(window, "localStorage", {
            get() { throw new DOMException("blocked", "SecurityError"); },
        });"""
    )
    page.goto("/")
    expect(page.locator("#notice")).to_have_text(NO_STORAGE_TEXT)
    paste_and_import(page, fixture_text())
    expect(page.locator("#summary")).to_have_text(FIXTURE_SUMMARY)

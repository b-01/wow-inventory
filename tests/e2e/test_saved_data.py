"""Saved data: export and import elsewhere, deleting it, full storage and unreadable data."""

import json
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from conftest import FIXTURE_SUMMARY, import_fixture, paste_and_import
from playwright.sync_api import Browser, Page, expect

STILL_FULL_TEXT = (
    "Storage is still full. The data is shown, but it will be gone when you close the page."
)
NOT_SAVED_TEXT = "The data is shown, but it isn't saved yet."
UNREADABLE_TEXT = (
    "Your saved data can't be read by this version of the site. Import the file again."
)


def stored(page: Page, key: str) -> Any:
    return page.evaluate("key => localStorage.getItem(key)", key)


def test_export_then_import_in_another_browser_gives_the_same_snapshot(
    page: Page, browser: Browser, browser_context_args: dict[str, Any], tmp_path: Path
) -> None:
    page.clock.set_fixed_time(datetime(2026, 11, 29, 10, 0, tzinfo=UTC))
    page.goto("/")
    import_fixture(page)
    with page.expect_download() as info:
        page.click("#export")
    download = info.value
    assert download.suggested_filename == "forever-inventory-2026-11-29-1000.json"
    exported = tmp_path / download.suggested_filename
    download.save_as(exported)
    saved_a = stored(page, "fiv.snapshot.v1")

    context_b = browser.new_context(**browser_context_args)
    try:
        page_b = context_b.new_page()
        page_b.goto("/")
        page_b.set_input_files("#file-input", exported)
        expect(page_b.locator("#summary")).to_have_text(FIXTURE_SUMMARY)
        saved_b = stored(page_b, "fiv.snapshot.v1")
    finally:
        context_b.close()
    assert json.loads(saved_a) == json.loads(saved_b)


def test_delete_all_data_asks_first(page: Page) -> None:
    page.goto("/")
    import_fixture(page)
    page.evaluate(
        """() => {
            localStorage.setItem("fiv.items.v1", "{}");
            localStorage.setItem("fiv.settings.v1", "{}");
        }"""
    )

    page.goto("/#/settings")
    page.once("dialog", lambda dialog: dialog.dismiss())
    page.click("#delete-all")
    expect(page.locator("#summary")).to_have_text(FIXTURE_SUMMARY)
    assert stored(page, "fiv.snapshot.v1") is not None

    page.once("dialog", lambda dialog: dialog.accept())
    page.click("#delete-all")
    expect(page.locator("#summary")).to_be_hidden()
    expect(page.locator("#export")).to_be_hidden()
    expect(page.locator("#notice")).to_have_text("All data deleted.")
    assert stored(page, "fiv.snapshot.v1") is None
    assert stored(page, "fiv.items.v1") is None
    assert stored(page, "fiv.settings.v1") == "{}"

    page.reload()
    expect(page.locator("#summary")).to_be_hidden()


def test_delete_all_data_leaves_nothing_from_the_file_on_the_page(page: Page) -> None:
    page.goto("/?debug=1")
    paste_and_import(page, 'SYNDICATOR_DATA = { Characters = { ["A-R"] = { newThing = 1 } } }')
    expect(page.locator("#summary")).to_have_text("1 character · 0 guilds · 0 item stacks · 0c")
    expect(page.locator("#debug")).to_be_visible()

    page.click("#nav a[href='#/settings']")
    page.once("dialog", lambda dialog: dialog.accept())
    page.click("#delete-all")
    expect(page.locator("#notice")).to_have_text("All data deleted.")
    expect(page.locator("#paste")).to_have_value("")
    expect(page.locator("#debug")).to_be_hidden()
    expect(page.locator("#unknown-keys li")).to_have_count(0)


def test_delete_all_data_clears_the_overview_and_the_header(page: Page) -> None:
    """The hidden pages and header lines must not keep names or gold from the file."""
    page.goto("/")
    import_fixture(page)
    expect(page.locator("#overview .character")).to_have_count(4)
    page.locator(".character .name a", has_text="Alpha Test").click()
    expect(page.locator("#character .slot").first).to_be_visible()

    page.click("#nav a[href='#/settings']")
    page.once("dialog", lambda dialog: dialog.accept())
    page.click("#delete-all")
    expect(page.locator("#notice")).to_have_text("All data deleted.")
    expect(page.locator("#overview .character")).to_have_count(0)
    expect(page.locator("#overview")).not_to_contain_text("Test")
    expect(page.locator("#character .slot")).to_have_count(0)
    expect(page.locator("#character")).not_to_contain_text("Alpha")
    for line in ("#imported-at", "#file-saved-at", "#summary"):
        expect(page.locator(line)).to_have_text("")


def test_storage_full_offers_to_clear_the_item_cache(page: Page) -> None:
    page.goto("/")
    # Chromium keeps about 5,242,880 characters. This leaves about 12,880; the fixture's
    # snapshot needs about 40,950.
    page.evaluate('localStorage.setItem("fiv.items.v1", "x".repeat(5_230_000))')
    import_fixture(page)
    expect(page.locator("#storage-full")).to_be_visible()
    expect(page.locator("#storage-full")).to_contain_text("Storage full: clear the item cache?")
    expect(page.locator("#notice")).to_have_text(NOT_SAVED_TEXT)

    page.click("#clear-cache")
    expect(page.locator("#storage-full")).to_be_hidden()
    expect(page.locator("#notice")).to_have_text("")
    assert stored(page, "fiv.snapshot.v1") is not None
    assert stored(page, "fiv.items.v1") is None


def test_storage_still_full_says_the_data_is_not_kept(page: Page) -> None:
    page.goto("/")
    page.evaluate('localStorage.setItem("other", "x".repeat(5_230_000))')
    import_fixture(page)
    expect(page.locator("#storage-full")).to_be_visible()

    page.click("#clear-cache")
    expect(page.locator("#notice")).to_have_text(STILL_FULL_TEXT)
    expect(page.locator("#storage-full")).to_be_hidden()


def test_unreadable_saved_data_asks_to_import_again(page: Page) -> None:
    page.goto("/")
    page.evaluate(
        "data => localStorage.setItem('fiv.snapshot.v1', data)",
        '{"format":"fiv-snapshot","schemaVersion":99}',
    )
    page.reload()
    expect(page.locator("#notice")).to_have_text(UNREADABLE_TEXT)
    expect(page.locator("#summary")).to_be_hidden()

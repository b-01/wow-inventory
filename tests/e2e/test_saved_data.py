"""Saved data: export and import elsewhere, deleting it, full storage and unreadable data."""

import json
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from conftest import (
    FIXTURE_SUMMARY,
    WOWHEAD_HOSTS,
    import_fixture,
    new_context,
    paste_and_import,
)
from playwright.sync_api import Browser, Page, expect

STILL_FULL_TEXT = (
    "Storage is still full. The data is shown, but it will be gone when you close the page."
)
NOT_SAVED_TEXT = "The data is shown, but it isn't saved yet."
TOOLTIP_SCRIPT_URL = "https://wow.zamimg.com/js/tooltips.js"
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

    context_b = new_context(browser, browser_context_args)
    # The other browser is a test too, so Wowhead stays blocked there (spec §11).
    wowhead: dict[str, str] = {}
    context_b.on(
        "requestfinished",
        lambda r: wowhead.update({r.url: "reached"}) if WOWHEAD_HOSTS.match(r.url) else None,
    )
    context_b.on(
        "requestfailed",
        lambda r: wowhead.update({r.url: "blocked"}) if WOWHEAD_HOSTS.match(r.url) else None,
    )
    try:
        page_b = context_b.new_page()
        page_b.goto("/")
        page_b.set_input_files("#file-input", exported)
        expect(page_b.locator("#summary")).to_have_text(FIXTURE_SUMMARY)
        saved_b = stored(page_b, "fiv.snapshot.v1")
        for _ in range(100):
            if TOOLTIP_SCRIPT_URL in wowhead:
                break
            page_b.wait_for_timeout(50)
    finally:
        context_b.close()
    assert json.loads(saved_a) == json.loads(saved_b)
    assert wowhead == {TOOLTIP_SCRIPT_URL: "blocked"}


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


SETTING_NOT_SAVED_TEXT = "The setting is changed, but it isn't saved yet."
SETTING_STILL_FULL_TEXT = (
    "Storage is still full. The setting is changed, but it will be gone when you close the page."
)


def fill_storage(page: Page, key: str) -> None:
    """Fills localStorage to the last character with one long value under `key`."""
    page.evaluate(
        """key => {
          let fits = 0;
          let tooBig = 6_000_000;
          while (tooBig - fits > 1) {
            const size = Math.floor((fits + tooBig) / 2);
            try {
              localStorage.setItem(key, "x".repeat(size));
              fits = size;
            } catch {
              tooBig = size;
            }
          }
          localStorage.setItem(key, "x".repeat(fits));
        }""",
        key,
    )


def open_settings_with_full_storage(page: Page, key: str) -> None:
    page.goto("/#/settings")
    expect(page.locator("#settings")).to_be_visible()
    fill_storage(page, key)


def test_a_setting_that_cant_be_saved_says_so(page: Page) -> None:
    open_settings_with_full_storage(page, "fiv.items.v1")
    page.check("#setting-guild-gold")
    expect(page.locator("#storage-full")).to_be_visible()
    expect(page.locator("#notice")).to_have_text(SETTING_NOT_SAVED_TEXT)
    expect(page.locator("#setting-guild-gold")).to_be_checked()

    page.click("#clear-cache")
    expect(page.locator("#storage-full")).to_be_hidden()
    expect(page.locator("#notice")).to_have_text("")
    assert json.loads(stored(page, "fiv.settings.v1"))["includeGuildGold"] is True


def test_a_setting_still_not_saved_says_so(page: Page) -> None:
    open_settings_with_full_storage(page, "other")
    page.check("#setting-guild-gold")
    expect(page.locator("#storage-full")).to_be_visible()

    page.click("#clear-cache")
    expect(page.locator("#notice")).to_have_text(SETTING_STILL_FULL_TEXT)
    expect(page.locator("#storage-full")).to_be_hidden()


def test_a_later_saved_setting_clears_the_message(page: Page) -> None:
    open_settings_with_full_storage(page, "fiv.items.v1")
    page.check("#setting-guild-gold")
    expect(page.locator("#notice")).to_have_text(SETTING_NOT_SAVED_TEXT)

    page.evaluate('localStorage.removeItem("fiv.items.v1")')
    page.uncheck("#setting-guild-gold")
    expect(page.locator("#notice")).to_have_text("")
    expect(page.locator("#storage-full")).to_be_hidden()


def test_a_setting_that_cant_be_saved_keeps_the_import_message(page: Page) -> None:
    """The import not being saved matters more than a setting not being saved."""
    page.goto("/")
    page.evaluate('localStorage.setItem("other", "x".repeat(5_230_000))')
    import_fixture(page)
    expect(page.locator("#notice")).to_have_text(NOT_SAVED_TEXT)
    fill_storage(page, "other")

    page.click("#nav a[href='#/settings']")
    page.check("#setting-guild-gold")
    expect(page.locator("#setting-guild-gold")).to_be_checked()
    expect(page.locator("#notice")).to_have_text(NOT_SAVED_TEXT)
    expect(page.locator("#storage-full")).to_be_visible()


def test_an_import_asks_the_browser_to_keep_the_data(page: Page) -> None:
    page.add_init_script(
        """
        window.persistCalls = 0;
        const persist = navigator.storage.persist.bind(navigator.storage);
        navigator.storage.persist = () => {
            window.persistCalls += 1;
            return persist();
        };
        """
    )
    page.goto("/")
    expect(page.locator("#file-input")).to_be_attached()
    assert page.evaluate("window.persistCalls") == 0

    import_fixture(page)
    page.wait_for_function("window.persistCalls > 0")
    assert page.evaluate("window.persistCalls") == 1


def test_import_works_when_the_browser_wont_keep_data(page: Page) -> None:
    """Safari and Firefox may say no; the import must not care (spec §6.2)."""
    errors: list[str] = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.add_init_script(
        """
        navigator.storage.persisted = () => Promise.resolve(false);
        navigator.storage.persist = () => Promise.reject(new Error("no"));
        """
    )
    page.goto("/")
    import_fixture(page)
    expect(page.locator("#notice")).to_have_text("")
    page.wait_for_timeout(100)
    assert errors == []

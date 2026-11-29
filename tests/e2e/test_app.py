"""The app shell: which page shows for which address, the nav links and saved settings."""

import json
import re

from conftest import import_fixture
from playwright.sync_api import Page, expect


def test_import_opens_the_overview(page: Page) -> None:
    page.goto("/")
    import_fixture(page)
    expect(page.locator("#overview")).to_be_visible()
    expect(page.locator("#import")).to_be_hidden()
    expect(page).to_have_url(re.compile(r"#/$"))
    expect(page.locator("#nav a[href='#/']")).to_have_attribute("aria-current", "page")


def test_without_data_the_overview_shows_the_import_screen(page: Page) -> None:
    page.goto("/#/")
    expect(page.locator("#import")).to_be_visible()
    expect(page.locator("#overview")).to_be_hidden()

    page.goto("/#/settings")
    expect(page.locator("#settings")).to_be_visible()
    expect(page.locator("#import")).to_be_hidden()


def test_nav_links_and_the_back_button(page: Page) -> None:
    page.goto("/")
    import_fixture(page)

    page.click("#nav a[href='#/import']")
    expect(page.locator("#import")).to_be_visible()
    page.click("#nav a[href='#/settings']")
    expect(page.locator("#settings")).to_be_visible()
    expect(page.locator("#import")).to_be_hidden()

    page.go_back()
    expect(page.locator("#import")).to_be_visible()


def test_unknown_address_shows_the_overview(page: Page) -> None:
    page.goto("/")
    import_fixture(page)

    page.goto("/#/char/x/bags")
    expect(page.locator("#overview")).to_be_visible()
    page.goto("/#/nonsense")
    expect(page.locator("#overview")).to_be_visible()


def test_settings_are_saved(page: Page) -> None:
    page.goto("/#/settings")
    page.check("#setting-show-hidden")
    saved = page.evaluate('localStorage.getItem("fiv.settings.v1")')
    assert json.loads(saved) == {
        "includeGuildGold": False,
        "showHidden": True,
        "bagView": "separate",
        "wowhead": True,
    }

    page.reload()
    expect(page.locator("#setting-show-hidden")).to_be_checked()
    expect(page.locator("#setting-guild-gold")).not_to_be_checked()


def test_bag_view_setting_is_saved(page: Page) -> None:
    page.goto("/#/settings")
    page.select_option("#setting-bag-view", "combined")
    saved = page.evaluate('localStorage.getItem("fiv.settings.v1")')
    assert json.loads(saved)["bagView"] == "combined"

    page.reload()
    expect(page.locator("#setting-bag-view")).to_have_value("combined")


def test_a_failed_drop_on_another_page_shows_the_error(page: Page) -> None:
    """A file can be dropped on any page; its error must not land on the hidden Import screen."""
    page.goto("/")
    import_fixture(page)
    expect(page.locator("#overview")).to_be_visible()
    data_transfer = page.evaluate_handle(
        """() => {
            const data = new DataTransfer();
            data.items.add(new File(["SYNDICATOR_CONFIG = {}"], "Other.lua"));
            return data;
        }"""
    )
    page.dispatch_event("body", "drop", {"dataTransfer": data_transfer})
    expect(page.locator("#import")).to_be_visible()
    expect(page.locator("#status")).to_have_text(
        "This doesn't look like Syndicator's file (no SYNDICATOR_DATA found)."
    )


def test_switching_pages_starts_at_the_top(page: Page) -> None:
    page.set_viewport_size({"width": 360, "height": 740})
    page.goto("/")
    import_fixture(page)
    page.evaluate("window.scrollTo(0, document.body.scrollHeight)")
    assert page.evaluate("window.scrollY") > 0

    page.click("#nav a[href='#/import']")
    expect(page.locator("#import")).to_be_visible()
    page.wait_for_function("window.scrollY === 0", timeout=2000)


def test_a_new_page_is_announced(page: Page) -> None:
    """A screen reader hears the new page's name from a hidden status line, and the browser tab
    shows it too. Typing in the search box keeps the focus there and announces "Search" once."""
    announcer = page.locator("#page-announcer")
    page.goto("/#/settings")
    expect(page.locator("#settings")).to_be_visible()
    expect(announcer).to_have_text("")
    expect(page).to_have_title("Settings · Forever Inventory")

    page.click("#nav a[href='#/import']")
    expect(announcer).to_have_text("Import")
    import_fixture(page)
    expect(announcer).to_have_text("Overview")

    page.locator(".character .name a", has_text="Alpha Test").click()
    expect(announcer).to_have_text("Alpha Test · Bags")
    expect(page).to_have_title("Alpha Test · Bags · Forever Inventory")
    page.locator("#character-tabs a", has_text="Bank").click()
    expect(announcer).to_have_text("Alpha Test · Bank")

    # Every time the line is set, even to the same text, is recorded.
    page.evaluate(
        """() => {
            window.announced = [];
            const line = document.getElementById("page-announcer");
            new MutationObserver(() => window.announced.push(line.textContent))
                .observe(line, { childList: true, characterData: true, subtree: true });
        }"""
    )
    page.locator("#search-box").press_sequentially("lin", delay=200)
    expect(page.locator("#search-box")).to_have_value("lin")
    expect(page).to_have_url(re.compile(r"#/search\?q=lin$"))
    expect(announcer).to_have_text("Search")
    expect(page.locator("#search-box")).to_be_focused()
    assert page.evaluate("window.announced") == ["Search"]

    page.go_back()
    expect(announcer).to_have_text("Alpha Test · Bank")

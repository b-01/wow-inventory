"""Search: the box in the header, grouped results, their breakdown and the search address."""

import re

from conftest import TAGGED, import_fixture, paste_and_import
from playwright.sync_api import Page, expect

LINEN = ["Heavy Linen Gloves", "Linen Cloth", "Red Linen Bag"]
HINT = "Search all characters, e.g. 'linen'"


def search(page: Page, text: str) -> None:
    """Types into the search box key by key, as a person does."""
    page.locator("#search-box").press_sequentially(text)


def result_names(page: Page) -> list[str]:
    return page.locator(".result .item-name").all_text_contents()


def start_with_fixture(page: Page) -> None:
    page.goto("/")
    import_fixture(page)
    expect(page.locator("#overview")).to_be_visible()


def test_typing_shows_grouped_results(page: Page) -> None:
    start_with_fixture(page)
    search(page, "linen")
    expect(page).to_have_url(re.compile(r"#/search\?q=linen$"))
    expect(page.locator("#search")).to_be_visible()
    expect(page.locator(".result .item-name")).to_have_text(LINEN)
    expect(page.locator(".result-total")).to_have_text(["×1", "×51", "×2"])
    expect(page.locator("#search-status")).to_have_text("3 items")


def test_a_result_opens_its_breakdown(page: Page) -> None:
    start_with_fixture(page)
    search(page, "linen")
    cloth = page.locator(".result", has_text="Linen Cloth")
    cloth.locator("summary").click()
    expect(cloth.locator(".places li")).to_have_text(
        ["Bravo Test · Bags: 37", "Delta Test · Bags: 14"]
    )

    page.locator("#search-box").fill("")
    search(page, "hearth")
    expect(page.locator("#search-status")).to_have_text("1 item")


def test_typing_adds_one_history_entry(page: Page) -> None:
    start_with_fixture(page)
    search(page, "linen")
    expect(page.locator(".result .item-name")).to_have_text(LINEN)
    page.go_back()
    expect(page.locator("#overview")).to_be_visible()
    expect(page.locator("#search-box")).to_have_value("")


def test_the_box_keeps_its_text_and_focus(page: Page) -> None:
    start_with_fixture(page)
    search(page, "lin")
    # "lin" is also in "Healing" and "Berylline".
    expect(page.locator(".result")).to_have_count(8)
    search(page, "en cloth")
    expect(page.locator(".result .item-name")).to_have_text(["Linen Cloth"])
    box = page.locator("#search-box")
    expect(box).to_have_value("linen cloth")
    expect(box).to_be_focused()


def test_hint_and_nothing_found(page: Page) -> None:
    start_with_fixture(page)
    page.goto("/#/settings")
    expect(page.locator("#settings")).to_be_visible()
    page.goto("/#/search")
    expect(page.locator("#search")).to_be_visible()
    expect(page.locator("#search-status")).to_have_text(HINT)
    expect(page.locator(".result")).to_have_count(0)
    expect(page.locator("#search-filters")).to_have_count(0)

    search(page, "zzz")
    expect(page.locator("#search-status")).to_have_text('Nothing found for "zzz".')


def test_id_search_and_enter(page: Page) -> None:
    start_with_fixture(page)
    search(page, "id:2589")
    page.locator("#search-box").press("Enter")
    expect(page.locator(".result .item-name")).to_have_text(["Linen Cloth"])
    expect(page.locator("#search-box")).not_to_be_focused()


def test_a_search_address_survives_a_reload(page: Page) -> None:
    start_with_fixture(page)
    page.goto("/#/settings")
    expect(page.locator("#settings")).to_be_visible()
    page.goto("/#/search?q=hearth")
    expect(page.locator("#search-box")).to_have_value("hearth")
    expect(page.locator(".result .item-name")).to_have_text(["Hearthstone"])

    page.reload()
    expect(page.locator("#search-box")).to_have_value("hearth")
    expect(page.locator(".result .item-name")).to_have_text(["Hearthstone"])


def test_text_from_the_file_stays_text_in_results(page: Page) -> None:
    page.goto("/")
    paste_and_import(page, TAGGED)
    expect(page.locator("#overview")).to_be_visible()
    search(page, "<i>")
    expect(page.locator(".result .item-name")).to_have_text(["<i>x</i>"])
    page.locator(".result summary").click()
    expect(page.locator(".result .places li").first).to_contain_text("<b>n</b> · Bags: 1")
    expect(page.locator("#search b, #search i, #search u")).to_have_count(0)


def test_delete_all_data_empties_the_search(page: Page) -> None:
    start_with_fixture(page)
    search(page, "linen")
    expect(page.locator(".result")).to_have_count(3)

    page.click("#nav a[href='#/settings']")
    page.once("dialog", lambda dialog: dialog.accept())
    page.click("#delete-all")
    expect(page.locator("#notice")).to_have_text("All data deleted.")
    expect(page.locator("#search")).to_be_attached()
    expect(page.locator("#search")).not_to_contain_text("Linen")
    expect(page.locator("#search-box")).to_have_value("")
    expect(page.locator("#search-form")).to_be_attached()
    expect(page.locator("#search-form")).to_be_hidden()


def test_no_data_hides_the_search_box(page: Page) -> None:
    page.goto("/")
    expect(page.locator("#search-form")).to_be_attached()
    expect(page.locator("#search-form")).to_be_hidden()

    page.goto("/#/search?q=x")
    expect(page.locator("#import")).to_be_visible()

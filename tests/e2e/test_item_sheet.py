"""The item sheet: where an item is on the account, the Wowhead link, and closing it."""

from conftest import TAGGED, import_fixture, open_alpha, paste_and_import
from playwright.sync_api import Page, expect


def test_the_sheet_shows_where_an_item_is(page: Page) -> None:
    open_alpha(page)
    page.locator("#character-tabs a", has_text="Mail").click()
    page.locator(".mail-item", has_text="Heavy Leather").locator(".slot").click()

    sheet = page.locator("#item-sheet")
    expect(sheet).to_be_visible()
    expect(sheet.locator(".item-name")).to_have_text("Heavy Leather")
    expect(sheet.locator(".quality")).to_have_text("Common")
    expect(sheet.locator(".slot-count")).to_have_text("In this slot: 8")
    expect(sheet.locator(".total")).to_have_text("On the account: 55")
    expect(sheet.locator(".places li")).to_have_text(
        ["Alpha Test · Mail: 8", "Bravo Test · Bags: 47"]
    )
    wowhead = sheet.locator(".wowhead")
    expect(wowhead).to_have_text("Open on Wowhead")
    expect(wowhead).to_have_attribute("href", "https://www.wowhead.com/forever/item=4234")
    expect(wowhead).to_have_attribute("target", "_blank")
    expect(wowhead).to_have_attribute("rel", "noopener")


def test_escape_and_close_shut_the_sheet(page: Page) -> None:
    open_alpha(page)
    tile = page.locator("#character .slot").first
    tile.click()
    sheet = page.locator("#item-sheet")
    expect(sheet.locator(".item-name")).to_have_text("Hearthstone")
    expect(sheet).to_be_visible()
    page.keyboard.press("Escape")
    expect(sheet).to_be_hidden()
    expect(tile).to_be_focused()

    tile.click()
    expect(sheet).to_be_visible()
    sheet.get_by_role("button", name="Close").click()
    expect(sheet).to_be_hidden()
    expect(tile).to_be_focused()


def test_the_sheet_shows_item_text_as_text(page: Page) -> None:
    page.goto("/")
    paste_and_import(page, TAGGED)
    page.click(".character .name a")
    page.locator("#character .slot").first.click()
    expect(page.locator("#item-sheet .item-name")).to_have_text("<i>x</i>")
    expect(page.locator("#item-sheet i")).to_have_count(0)


def test_delete_all_data_empties_the_sheet(page: Page) -> None:
    """A closed sheet still holds the last item's text, so "Delete all data" must remove it."""
    page.goto("/")
    import_fixture(page)
    page.locator(".character .name a", has_text="Alpha Test").click()
    page.locator("#character .slot").first.click()
    expect(page.locator("#item-sheet")).to_contain_text("Hearthstone")
    page.keyboard.press("Escape")

    page.goto("/#/settings")
    page.once("dialog", lambda dialog: dialog.accept())
    page.click("#delete-all")
    expect(page.locator("#notice")).to_have_text("All data deleted.")
    expect(page.locator("#item-sheet")).to_be_attached()
    expect(page.locator("#item-sheet")).not_to_contain_text("Hearthstone")
    expect(page.locator("#item-sheet")).not_to_contain_text("Alpha")

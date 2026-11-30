"""The item sheet: where an item is on the account, the Wowhead link, and closing it."""

import re

from conftest import (
    ITEM_DATA,
    ODD_ITEMS,
    TAGGED,
    WOWHEAD_ANSWERS,
    import_fixture,
    open_alpha,
    paste_and_import,
    serve_wowhead,
)
from playwright.sync_api import Locator, Page, Route, expect

# Linen Cloth in the bags, bank and mail of 12 characters: 36 places in the sheet.
MANY_PLACES = (
    "SYNDICATOR_DATA = { Characters = { "
    + ", ".join(
        f'["C{i}-R"] = {{ bags = {{ {{ {{ itemID = 2589, itemCount = 1 }} }} }}, '
        "bankTabs = { { slots = { { itemID = 2589, itemCount = 1 } } } }, "
        "mail = { { itemID = 2589, itemCount = 1 } } }"
        for i in range(12)
    )
    + " } }"
)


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
    expect(page.locator("#item-sheet .places li")).to_have_text(
        ["<b>n</b> · Bags: 1", "<b>n</b> · Equipped: 1", "<b>n</b> · Mail: 1"]
    )
    expect(page.locator("#item-sheet b, #item-sheet i")).to_have_count(0)


def test_the_sheet_shows_odd_items(page: Page) -> None:
    page.goto("/")
    paste_and_import(page, ODD_ITEMS)
    page.click(".character .name a")
    sheet = page.locator("#item-sheet")

    page.locator("#character .slot").first.click()
    expect(sheet.locator(".item-name")).to_have_text("Item #1")
    expect(sheet.locator(".item-name")).not_to_have_attribute("data-quality", re.compile(".*"))
    expect(sheet.locator(".quality")).to_have_count(0)
    expect(sheet).not_to_contain_text("undefined")
    page.keyboard.press("Escape")
    expect(sheet).to_be_hidden()

    page.locator("#character .slot").nth(1).click()
    expect(sheet.locator(".item-name")).to_have_attribute("data-quality", "9")
    expect(sheet.locator(".quality")).to_have_count(0)
    expect(sheet).not_to_contain_text("undefined")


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


def test_a_long_sheet_opens_at_its_top_on_a_phone(page: Page) -> None:
    """The dialog focuses its first focusable element; that must not scroll the name away."""
    page.set_viewport_size({"width": 360, "height": 640})
    page.goto("/")
    paste_and_import(page, MANY_PLACES)
    page.locator(".character .name a").first.click()
    page.locator("#character .slot").first.click()
    expect(page.locator("#item-sheet .places li")).to_have_count(36)
    expect(page.locator("#item-sheet .item-name")).to_be_in_viewport()
    expect(page.locator("#item-sheet .wowhead")).not_to_be_focused()


def test_back_closes_the_sheet(page: Page) -> None:
    open_alpha(page)
    page.locator("#character .slot").first.click()
    expect(page.locator("#item-sheet")).to_be_visible()
    page.go_back()
    expect(page.locator("#overview")).to_be_visible()
    expect(page.locator("#item-sheet")).to_be_attached()
    expect(page.locator("#item-sheet")).to_be_hidden()


def test_a_tap_outside_closes_the_sheet(page: Page) -> None:
    page.set_viewport_size({"width": 360, "height": 740})
    open_alpha(page)
    tile = page.locator("#character .slot").first
    tile.click()
    sheet = page.locator("#item-sheet")
    expect(sheet).to_be_visible()

    # A click on the sheet's padding lands on the dialog itself, like a click on the backdrop.
    sheet.click(position={"x": 4, "y": 4})
    expect(sheet).to_be_visible()

    page.mouse.click(4, 730)
    expect(sheet).to_be_hidden()
    expect(tile).to_be_focused()


def test_dragging_a_selection_out_of_the_sheet_keeps_it_open(page: Page) -> None:
    """Selecting text that ends on the backdrop gives a click on the dialog outside its box."""
    page.set_viewport_size({"width": 360, "height": 740})
    open_alpha(page)
    page.locator("#character .slot").first.click()
    sheet = page.locator("#item-sheet")
    expect(sheet).to_be_visible()

    total = sheet.locator(".total").bounding_box()
    assert total is not None
    page.mouse.move(total["x"] + 2, total["y"] + total["height"] / 2)
    page.mouse.down()
    page.mouse.move(4, 730, steps=5)
    page.mouse.up()
    expect(sheet).to_be_visible()


def open_worn(page: Page, character: str, slot: int) -> Locator:
    """Opens the sheet of what the character wears in the slot, and returns the sheet. The fixture
    has to be imported."""
    page.goto(f"/#/char/{character}%20Test-Testrealm/equipped")
    page.locator(f'#paper-doll [data-slot="{slot}"] .slot').click()
    sheet = page.locator("#item-sheet")
    expect(sheet).to_be_visible()
    return sheet


def test_the_sheet_shows_the_stats(page: Page) -> None:
    serve_wowhead(page)
    page.goto("/")
    import_fixture(page)
    sheet = open_worn(page, "Alpha", 1)
    expect(sheet.locator(".item-name")).to_have_text("Defender's Leather Helm")
    expect(sheet.locator(".stats li")).to_have_text(["84 Armor", "+12 Strength", "+13 Stamina"])
    expect(sheet.locator(".stats-note")).to_have_count(0)


def test_the_stats_have_the_suffix_and_the_enchant(page: Page) -> None:
    serve_wowhead(page)
    page.goto("/")
    import_fixture(page)
    sheet = open_worn(page, "Alpha", 9)
    expect(sheet.locator(".item-name")).to_have_text("Potent Bands of the Beast")
    expect(sheet.locator(".stats li")).to_have_text(
        ["55 Armor", "+4 Strength", "+5 Agility", "+8 Stamina"]
    )
    page.keyboard.press("Escape")

    sheet = open_worn(page, "Alpha", 5)
    expect(sheet.locator(".item-name")).to_have_text("Barbaric Harness")
    expect(sheet.locator(".stats li")).to_have_text(
        ["106 Armor", "+7 Strength", "+8 Agility", "+8 Stamina", "Stamina +4 and Armor +32"]
    )


def test_an_item_without_stats_shows_none(page: Page) -> None:
    serve_wowhead(page)
    open_alpha(page)
    page.locator('#character [data-item-id="6948"]').first.click()
    sheet = page.locator("#item-sheet")
    expect(sheet.locator(".item-name")).to_have_text("Hearthstone")
    # The box is there from the start and says "Loading" until Wowhead's answer is read.
    expect(sheet.locator(".stats")).to_have_count(1)
    expect(sheet.locator(".stats-note")).to_have_count(0)
    expect(sheet.locator(".stats li")).to_have_count(0)
    expect(sheet.locator(".stats")).to_be_hidden()


def test_blocked_wowhead_says_the_stats_couldnt_load(page: Page) -> None:
    page.goto("/")
    import_fixture(page)
    sheet = open_worn(page, "Alpha", 1)
    expect(sheet.locator(".stats-note")).to_have_text("Couldn't load the stats from Wowhead.")
    expect(sheet.locator(".stats li")).to_have_count(0)


def test_wowhead_off_says_how_to_see_the_stats(page: Page) -> None:
    asked = serve_wowhead(page)
    page.goto("/")
    import_fixture(page)
    page.goto("/#/settings")
    page.uncheck("#setting-wowhead")
    sheet = open_worn(page, "Alpha", 1)
    expect(sheet.locator(".stats-note")).to_have_text(
        "Turn on Wowhead in Settings to see the stats."
    )
    page.wait_for_timeout(300)
    assert asked == []


def test_a_late_answer_stays_out_of_another_items_sheet(page: Page) -> None:
    serve_wowhead(page)
    held: list[Route] = []

    def hold_the_helm(route: Route) -> None:
        if "/item/252455?" in route.request.url:
            held.append(route)
        else:
            route.fallback()

    page.route(ITEM_DATA, hold_the_helm)
    page.goto("/")
    import_fixture(page)
    sheet = open_worn(page, "Alpha", 1)
    expect(sheet.locator(".stats-note")).to_have_text("Loading stats from Wowhead…")
    page.keyboard.press("Escape")

    sheet = open_worn(page, "Alpha", 9)
    expect(sheet.locator(".stats li")).to_have_count(4)
    body = (WOWHEAD_ANSWERS / "252455.json").read_text()
    for route in held:
        route.fulfill(
            status=200,
            headers={"access-control-allow-origin": "*"},
            content_type="application/json",
            body=body,
        )
    # The helm's icon came in the same batch of answers.
    expect(page.locator('#paper-doll [data-slot="1"] img.icon')).to_be_visible()
    page.wait_for_timeout(100)
    expect(sheet.locator(".item-name")).to_have_text("Potent Bands of the Beast")
    expect(sheet.locator(".stats li")).to_have_text(
        ["55 Armor", "+4 Strength", "+5 Agility", "+8 Stamina"]
    )


def test_the_stats_fit_a_phone(page: Page) -> None:
    serve_wowhead(page)
    page.set_viewport_size({"width": 360, "height": 740})
    page.goto("/")
    import_fixture(page)
    sheet = open_worn(page, "Bravo", 18)
    expect(sheet.locator(".item-name")).to_have_text("Lesser Magic Wand")
    stats = sheet.locator(".stats li")
    expect(stats).to_have_count(4)
    sheet_box = sheet.bounding_box()
    assert sheet_box is not None
    assert sheet_box["x"] >= 0
    assert sheet_box["x"] + sheet_box["width"] <= 360
    for line in stats.all():
        box = line.bounding_box()
        assert box is not None
        assert box["x"] + box["width"] <= sheet_box["x"] + sheet_box["width"]

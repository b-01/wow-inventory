"""The look: the dark theme, and pages that fit a phone screen."""

from conftest import import_fixture, open_alpha, paste_and_import
from playwright.sync_api import FloatRect, Page, expect

PHONE_WIDTH = 360
ALPHA = "/#/char/Alpha%20Test-Testrealm"
LONG = "a" * 60
LONG_TEXTS = (
    'SYNDICATOR_DATA = { Characters = { ["Long-R"] = { details = { '
    f'className = "{LONG}", race = "{LONG}", faction = "{LONG}" }} }} }} }}'
)


def page_width(page: Page) -> int:
    width: int = page.evaluate("document.documentElement.scrollWidth")
    return width


def test_the_theme_is_dark(page: Page) -> None:
    page.goto("/")
    background = page.evaluate("getComputedStyle(document.body).backgroundColor")
    assert background == "rgb(14, 14, 18)"


def test_pages_fit_a_phone_screen(page: Page) -> None:
    """Nothing may make a 360 px wide page scroll sideways, not even the long file path."""
    page.set_viewport_size({"width": PHONE_WIDTH, "height": 740})
    page.goto("/")
    expect(page.locator("#import")).to_be_visible()
    assert page_width(page) <= PHONE_WIDTH

    import_fixture(page)
    expect(page.locator("#overview")).to_be_visible()
    assert page_width(page) <= PHONE_WIDTH

    page.goto("/#/settings")
    expect(page.locator("#settings")).to_be_visible()
    assert page_width(page) <= PHONE_WIDTH

    page.goto(f"{ALPHA}/bags")
    expect(page.locator("#character .group").first).to_be_visible()
    assert page_width(page) <= PHONE_WIDTH

    page.goto(f"{ALPHA}/bank")
    page.click("button[data-view=combined]")
    expect(page.locator("#character .group h3")).to_have_text(["Bank 55/58"])
    assert page_width(page) <= PHONE_WIDTH

    page.goto(f"{ALPHA}/mail")
    page.locator("#character .slot").first.click()
    sheet = page.locator("#item-sheet")
    expect(sheet).to_be_visible()
    assert page_width(page) <= PHONE_WIDTH
    box = sheet.bounding_box()
    assert box is not None
    assert box["x"] >= 0
    assert box["x"] + box["width"] <= PHONE_WIDTH


def css(page: Page, selector: str, property: str) -> str:
    value: str = page.locator(selector).first.evaluate(
        "(element, property) => getComputedStyle(element)[property]", property
    )
    return value


def test_slot_tiles_follow_the_spec(page: Page) -> None:
    """Spec §10: 40 px tiles (36 px on a phone), quality colours, dimmed empty slots."""
    open_alpha(page)
    box = page.locator("#character .slot").first.bounding_box()
    assert box is not None
    assert (box["width"], box["height"]) == (40, 40)
    assert css(page, "#character .slot.empty", "backgroundColor") == "rgb(18, 18, 22)"

    page.locator("#character-tabs a", has_text="Mail").click()
    uncommon = ".mail-item:first-child"
    assert css(page, f"{uncommon} .slot", "borderTopColor") == "rgb(30, 255, 0)"
    assert css(page, f"{uncommon} .slot", "color") == "rgb(30, 255, 0)"
    assert css(page, f"{uncommon} .item-name", "color") == "rgb(30, 255, 0)"

    page.set_viewport_size({"width": PHONE_WIDTH, "height": 740})
    box = page.locator("#character .slot").first.bounding_box()
    assert box is not None
    assert (box["width"], box["height"]) == (36, 36)


def test_cards_fit_a_phone_with_big_text(page: Page) -> None:
    """Some people set 24 px as their browser's text size; the cards must still fit."""
    page.set_viewport_size({"width": PHONE_WIDTH, "height": 740})
    page.goto("/")
    page.add_style_tag(content="html { font-size: 24px }")
    import_fixture(page)
    expect(page.locator(".character").first).to_be_visible()
    assert page_width(page) <= PHONE_WIDTH


def test_long_card_texts_fit_a_phone(page: Page) -> None:
    """A class, race or faction with no spaces must wrap instead of widening the page."""
    page.set_viewport_size({"width": PHONE_WIDTH, "height": 740})
    page.goto("/")
    paste_and_import(page, LONG_TEXTS)
    expect(page.locator(".character .faction")).to_have_text(LONG)
    assert page_width(page) <= PHONE_WIDTH

    page.click(".character .name a")
    expect(page.locator("#character .details")).to_contain_text(LONG[1:])
    assert page_width(page) <= PHONE_WIDTH


def test_the_paper_doll_keeps_its_shape_on_a_phone(page: Page) -> None:
    """Spec §6.6: below 480 px the doll keeps its three columns, with tiles of at least 34 px."""
    page.set_viewport_size({"width": PHONE_WIDTH, "height": 740})
    open_alpha(page)
    page.locator("#character-tabs a", has_text="Equipped").click()
    expect(page.locator("#paper-doll")).to_be_visible()
    assert page_width(page) <= PHONE_WIDTH

    def box(selector: str) -> FloatRect:
        found = page.locator(selector).bounding_box()
        assert found is not None, selector
        return found

    head = box('[data-slot="1"] .slot')
    hands = box('[data-slot="10"] .slot')
    centre = box(".doll-centre")
    assert head["y"] == hands["y"]
    assert head["x"] < centre["x"] < hands["x"]

    wrist = box('[data-slot="9"] .slot')
    weapons = [box(f'[data-slot="{slot}"] .slot') for slot in ("16", "17", "18")]
    assert {weapon["y"] for weapon in weapons} == {weapons[0]["y"]}
    assert weapons[0]["y"] >= wrist["y"] + wrist["height"]

    tiles = page.locator("#paper-doll .slot")
    expect(tiles).to_have_count(19)
    for i in range(19):
        tile = tiles.nth(i).bounding_box()
        assert tile is not None
        assert tile["width"] >= 34

    page.set_viewport_size({"width": 1280, "height": 800})
    assert box('[data-slot="1"] .slot')["width"] == 40


def test_empty_slot_names_fit_their_tiles_on_a_phone(page: Page) -> None:
    """A name wider than its tile would spill over the next slot. 'Shoulder' is the widest."""
    page.set_viewport_size({"width": PHONE_WIDTH, "height": 740})
    page.goto("/")
    paste_and_import(page, 'SYNDICATOR_DATA = { Characters = { ["Bare-R"] = {} } }')
    page.click(".character .name a")
    page.locator("#character-tabs a", has_text="Equipped").click()
    expect(page.locator("#paper-doll .placeholder")).to_have_count(19)
    too_wide = page.evaluate(
        """() => [...document.querySelectorAll("#paper-doll .placeholder")]
            .filter((tile) => tile.scrollWidth > tile.clientWidth)
            .map((tile) => tile.textContent)"""
    )
    assert too_wide == []

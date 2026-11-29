"""The look: the dark theme, and pages that fit a phone screen."""

from conftest import import_fixture, open_alpha
from playwright.sync_api import Page, expect

PHONE_WIDTH = 360
ALPHA = "/#/char/Alpha%20Test-Testrealm"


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

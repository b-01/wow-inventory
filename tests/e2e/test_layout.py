"""The look: the dark theme, and pages that fit a phone screen."""

from conftest import import_fixture
from playwright.sync_api import Page, expect

PHONE_WIDTH = 360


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

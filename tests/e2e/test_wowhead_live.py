"""Checks against the real Wowhead: real icons, a real Forever tooltip and real stats. They need
the network, so they only run with `deno task live`, not in `deno task check`."""

import pytest
from conftest import import_fixture
from playwright.sync_api import Page, expect

pytestmark = pytest.mark.live


def test_live_icons_and_a_forever_tooltip(page: Page) -> None:
    # Neither the site nor Wowhead's script may cause an error on the page.
    errors: list[str] = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto("/")
    import_fixture(page)
    page.goto("/#/char/Alpha%20Test-Testrealm/equipped")
    head = page.locator('#paper-doll [data-slot="1"] .slot')
    expect(head.locator("img.icon")).to_be_visible()
    page.wait_for_function(
        "img => img.complete && img.naturalWidth > 0",
        arg=head.locator("img.icon").element_handle(),
    )

    # 252455 exists only on Forever, so a tooltip with its name shows Forever's data.
    head.hover()
    tooltip = page.locator(".wowhead-tooltip").first
    expect(tooltip).to_be_visible()
    assert tooltip.inner_text().splitlines()[0] == "Defender's Leather Helm"

    # The suffix's stats come only with the bonus ID from the link.
    page.mouse.move(0, 0)
    expect(tooltip).to_be_hidden()
    page.locator('#paper-doll [data-slot="9"] .slot').hover()
    expect(tooltip).to_be_visible()
    expect(tooltip).to_contain_text("Potent Bands of the Beast")
    expect(tooltip).to_contain_text("+5 Agility")

    # The tooltip can cover the tile, so the sheet is opened with the keyboard.
    page.mouse.move(0, 0)
    url = page.url
    head.focus()
    page.keyboard.press("Enter")
    expect(page.locator("#item-sheet")).to_be_visible()
    assert page.url == url
    expect(page.locator("#item-sheet .stats li").first).to_have_text("84 Armor")

    # The suffix's stats come only with the bonus ID from the link.
    page.keyboard.press("Escape")
    wrist = page.locator('#paper-doll [data-slot="9"] .slot')
    wrist.focus()
    page.keyboard.press("Enter")
    expect(page.locator("#item-sheet .item-name")).to_have_text("Potent Bands of the Beast")
    expect(page.locator("#item-sheet .stats li", has_text="+5 Agility")).to_have_count(1)
    assert errors == []

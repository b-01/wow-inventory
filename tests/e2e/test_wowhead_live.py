"""Checks against the real Wowhead: real icons and a real Forever tooltip. They need the network,
so they only run with `deno task live`, not in `deno task check`."""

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

    # The tooltip can cover the tile, so the sheet is opened with the keyboard.
    page.mouse.move(0, 0)
    url = page.url
    head.focus()
    page.keyboard.press("Enter")
    expect(page.locator("#item-sheet")).to_be_visible()
    assert page.url == url
    assert errors == []

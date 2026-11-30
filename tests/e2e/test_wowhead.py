"""Wowhead (spec §6.10): icons on tiles from the item data, the item cache, the setting, and
tiles as links for Wowhead's tooltip script.

Wowhead is blocked in every test; serve_wowhead replays real answers saved from Wowhead.
test_wowhead_live.py checks the real Wowhead.
"""

import json
from collections.abc import Callable, Iterator
from typing import Any

import pytest
from conftest import (
    ICONS,
    ITEM_DATA,
    WOWHEAD_ANSWERS,
    import_fixture,
    new_context,
    paste_and_import,
    serve_wowhead,
)
from playwright.sync_api import Browser, Page, Route, expect

ALPHA = "/#/char/Alpha%20Test-Testrealm"
BRAVO = "/#/char/Bravo%20Test-Testrealm"
LINEN_ICON = "https://wow.zamimg.com/images/wow/icons/medium/inv_fabric_linen_01.jpg"
TOOLTIP_SCRIPT = 'script[src="https://wow.zamimg.com/js/tooltips.js"]'


@pytest.fixture(autouse=True)
def page_errors(page: Page) -> Iterator[list[str]]:
    """No test here may cause an error on the page."""
    errors: list[str] = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    yield errors
    assert errors == []


def start(page: Page) -> None:
    page.goto("/")
    import_fixture(page)
    expect(page.locator("#overview")).to_be_visible()


def open_tab(page: Page, character: str, tab: str) -> None:
    page.goto(f"{character}/{tab}")
    expect(page.locator(f'#character [aria-current="page"][href$="/{tab}"]')).to_be_visible()


def tile_ids(page: Page) -> set[int]:
    ids: list[int] = page.eval_on_selector_all(
        "#character .slot[data-item-id]", "tiles => tiles.map(t => Number(t.dataset.itemId))"
    )
    return set(ids)


def wait_until(page: Page, check: Callable[[], bool], timeout_ms: int = 5000) -> None:
    """Waits until check() is true, letting Playwright answer requests meanwhile."""
    for _ in range(timeout_ms // 50):
        if check():
            return
        page.wait_for_timeout(50)
    assert check()


def stored_items(page: Page) -> dict[str, dict[str, object]]:
    text = page.evaluate('localStorage.getItem("fiv.items.v1")')
    items: dict[str, dict[str, object]] = json.loads(text) if text else {}
    return items


def hold_item_data(page: Page) -> list[Route]:
    """Item data requests wait until answer_held answers them."""
    held: list[Route] = []
    page.route(ITEM_DATA, lambda route: held.append(route))
    return held


def answer_held(held: list[Route]) -> None:
    """Answers every held request with Linen Cloth's data."""
    body = (WOWHEAD_ANSWERS / "2589.json").read_text()
    for route in held:
        route.fulfill(
            status=200,
            headers={"access-control-allow-origin": "*"},
            content_type="application/json",
            body=body,
        )


def test_tiles_show_wowhead_icons(page: Page) -> None:
    serve_wowhead(page)
    start(page)
    open_tab(page, BRAVO, "bags")
    icon = page.locator('#character [data-item-id="2589"] img.icon').first
    expect(icon).to_have_attribute("src", LINEN_ICON)


def test_each_item_is_asked_for_once(page: Page) -> None:
    asked = serve_wowhead(page)
    start(page)
    open_tab(page, BRAVO, "bags")
    bags = tile_ids(page)
    open_tab(page, BRAVO, "bank")
    bank = tile_ids(page)
    open_tab(page, BRAVO, "bags")
    shown = bags | bank
    assert 2589 in shown
    wait_until(page, lambda: len(asked) >= len(shown))
    # Time for any request asked twice to arrive as well.
    page.wait_for_timeout(300)
    assert len(asked) == len(set(asked))
    assert set(asked) == shown


def test_blocked_wowhead_keeps_the_initials(page: Page) -> None:
    start(page)
    with page.expect_event("requestfailed", lambda r: ITEM_DATA.match(r.url) is not None):
        open_tab(page, ALPHA, "bags")
    expect(page.locator("#character .slot .icon")).to_have_count(0)
    expect(page.locator("#character .slot[data-item-id] .initials").first).to_be_visible()


def test_icons_are_kept_for_a_reload(page: Page) -> None:
    serve_wowhead(page)
    start(page)
    open_tab(page, BRAVO, "bags")
    expect(page.locator('#character [data-item-id="2589"] img.icon').first).to_be_visible()
    wait_until(page, lambda: "2589" in stored_items(page))
    linen = stored_items(page)["2589"]
    assert {key: linen[key] for key in ("name", "quality", "icon")} == {
        "name": "Linen Cloth",
        "quality": 1,
        "icon": "inv_fabric_linen_01",
    }
    assert isinstance(linen["fetchedAt"], int | float)

    page.route(ITEM_DATA, lambda route: route.abort())
    page.reload()
    expect(page.locator('#character [data-item-id="2589"] img.icon').first).to_be_visible()


def test_a_broken_icon_shows_the_initials(page: Page) -> None:
    serve_wowhead(page)
    page.route(ICONS, lambda route: route.abort())
    icon_requests: list[str] = []
    page.on("request", lambda r: icon_requests.append(r.url) if LINEN_ICON in r.url else None)
    start(page)
    with page.expect_event("requestfailed", lambda request: LINEN_ICON in request.url):
        open_tab(page, BRAVO, "bags")
    tile = page.locator('#character [data-item-id="2589"]').first
    expect(tile.locator(".icon")).to_have_count(0)
    expect(tile.locator(".initials")).to_be_visible()

    # An icon that failed isn't asked for again until the page is loaded again.
    open_tab(page, BRAVO, "bank")
    open_tab(page, BRAVO, "bags")
    page.wait_for_timeout(300)
    assert len(icon_requests) == 1


def test_wowhead_off_asks_nothing(page: Page) -> None:
    asked = serve_wowhead(page)
    start(page)
    page.goto("/#/settings")
    page.uncheck("#setting-wowhead")
    open_tab(page, BRAVO, "bags")
    page.wait_for_timeout(300)
    assert asked == []
    expect(page.locator(".icon")).to_have_count(0)
    settings = json.loads(page.evaluate('localStorage.getItem("fiv.settings.v1")'))
    assert settings["wowhead"] is False


def test_search_results_and_the_sheet_get_icons(page: Page) -> None:
    serve_wowhead(page)
    start(page)
    page.locator("#search-box").press_sequentially("linen")
    cloth = page.locator(".result", has_text="Linen Cloth")
    expect(cloth.locator(".slot img.icon")).to_have_attribute("src", LINEN_ICON)

    open_tab(page, BRAVO, "bags")
    page.locator('#character [data-item-id="2589"]').first.click()
    expect(page.locator("#item-sheet .slot img.icon")).to_have_attribute(
        "src", "https://wow.zamimg.com/images/wow/icons/large/inv_fabric_linen_01.jpg"
    )


def test_delete_all_data_empties_the_item_cache(page: Page) -> None:
    asked = serve_wowhead(page)
    start(page)
    open_tab(page, BRAVO, "bags")
    expect(page.locator('#character [data-item-id="2589"] img.icon').first).to_be_visible()
    wait_until(page, lambda: "2589" in stored_items(page))

    page.goto("/#/settings")
    page.once("dialog", lambda dialog: dialog.accept())
    page.click("#delete-all")
    assert page.evaluate('localStorage.getItem("fiv.items.v1")') is None

    page.goto("/#/import")
    import_fixture(page)
    open_tab(page, BRAVO, "bags")
    wait_until(page, lambda: asked.count(2589) == 2)


def test_delete_all_data_while_loading_saves_nothing(page: Page) -> None:
    held = hold_item_data(page)
    start(page)
    open_tab(page, BRAVO, "bags")
    wait_until(page, lambda: len(held) == 6)
    page.goto("/#/settings")
    page.once("dialog", lambda dialog: dialog.accept())
    page.click("#delete-all")

    answer_held(held)
    page.wait_for_timeout(300)
    assert page.evaluate('localStorage.getItem("fiv.items.v1")') is None


def test_turning_wowhead_off_stops_waiting_requests(page: Page) -> None:
    held = hold_item_data(page)
    start(page)
    open_tab(page, BRAVO, "bags")
    wait_until(page, lambda: len(held) == 6)
    assert len(tile_ids(page)) > 6
    page.goto("/#/settings")
    page.uncheck("#setting-wowhead")

    answer_held(held)
    page.wait_for_timeout(300)
    assert len(held) == 6


def test_tiles_are_links_to_wowhead(page: Page) -> None:
    start(page)
    open_tab(page, ALPHA, "bags")
    tile = page.locator('#character [data-item-id="6948"]').first
    expect(tile).to_have_attribute("role", "button")
    expect(tile).to_have_attribute("href", "https://www.wowhead.com/forever/item=6948")


def test_tiles_open_the_sheet_by_click_enter_and_space(page: Page) -> None:
    start(page)
    open_tab(page, ALPHA, "bags")
    url = page.url
    tile = page.locator('#character [data-item-id="6948"]').first
    sheet = page.locator("#item-sheet")
    for key in ("click", "Enter", "Space"):
        if key == "click":
            tile.click()
        else:
            tile.focus()
            page.keyboard.press(key)
        expect(sheet).to_be_visible()
        assert page.url == url, key
        page.keyboard.press("Escape")
        expect(sheet).to_be_hidden()
        expect(tile).to_be_focused()


def test_the_tooltip_script_loads_on_a_pc(page: Page) -> None:
    page.goto("/")
    expect(page.locator("#import")).to_be_visible()
    expect(page.locator(TOOLTIP_SCRIPT)).to_have_count(0)
    import_fixture(page)
    expect(page.locator(TOOLTIP_SCRIPT)).to_have_count(1)
    assert page.evaluate("window.whTooltips") == {
        "colorLinks": False,
        "iconizeLinks": False,
        "renameLinks": False,
    }

    page.goto("/#/settings")
    page.uncheck("#setting-wowhead")
    page.reload()
    expect(page.locator("#settings")).to_be_visible()
    expect(page.locator(TOOLTIP_SCRIPT)).to_have_count(0)


def test_tiles_give_the_tooltip_the_suffix_and_the_enchant(page: Page) -> None:
    start(page)
    open_tab(page, ALPHA, "equipped")
    doll = page.locator("#paper-doll")
    # Potent Bands of the Beast, and the enchanted Barbaric Harness.
    expect(doll.locator('[data-slot="9"] .slot')).to_have_attribute("data-wowhead", "bonus=12752")
    expect(doll.locator('[data-slot="5"] .slot')).to_have_attribute("data-wowhead", "ench=8487")
    # Defender's Leather Helm has neither.
    head = doll.locator('[data-slot="1"] .slot')
    expect(head).to_have_attribute("data-item-id", "252455")
    assert head.get_attribute("data-wowhead") is None


def test_no_tooltip_script_on_a_phone(
    browser: Browser, browser_context_args: dict[str, Any]
) -> None:
    context = new_context(
        browser,
        browser_context_args,
        viewport={"width": 360, "height": 740},
        is_mobile=True,
        has_touch=True,
    )
    try:
        phone = context.new_page()
        phone.goto("/")
        import_fixture(phone)
        expect(phone.locator("#overview")).to_be_visible()
        expect(phone.locator(TOOLTIP_SCRIPT)).to_have_count(0)
        open_tab(phone, ALPHA, "bags")
        phone.locator("#character .slot[data-item-id]").first.tap()
        expect(phone.locator("#item-sheet")).to_be_visible()
    finally:
        context.close()


def test_wowhead_names_items_the_file_left_unnamed(page: Page) -> None:
    serve_wowhead(page)
    page.goto("/")
    paste_and_import(
        page,
        "SYNDICATOR_DATA = { Characters = { "
        '["N-R"] = { bags = { { { itemID = 2589, itemCount = 1 } } } } } }',
    )
    expect(page.locator("#overview")).to_be_visible()
    open_tab(page, "/#/char/N-R", "bags")
    tile = page.locator('#character [data-item-id="2589"]')
    expect(tile).to_have_attribute("aria-label", "1× Item #2589")
    expect(tile.locator("img.icon")).to_be_visible()

    # The name shows from the next drawing of the page on.
    open_tab(page, "/#/char/N-R", "bank")
    open_tab(page, "/#/char/N-R", "bags")
    expect(tile).to_have_attribute("aria-label", "1× Linen Cloth")
    expect(tile).to_have_attribute("data-quality", "1")
    page.locator("#search-box").press_sequentially("linen")
    expect(page.locator(".result .item-name")).to_have_text(["Linen Cloth"])


def test_show_icons_for_one_item(page: Page) -> None:
    """When one item's data arrives, only that item's tiles are looked at."""
    serve_wowhead(page)
    start(page)
    # With the setting off the site adds no icons itself, so every icon below is from this call.
    page.goto("/#/settings")
    page.uncheck("#setting-wowhead")
    open_tab(page, ALPHA, "bags")
    page.evaluate(
        """async () => {
            const { showIcons } = await import("./js/views/slots.js");
            showIcons(document.querySelector("#character"), () => "inv_misc_rune_01", 6948);
        }"""
    )
    hearthstones = page.locator('#character .slot[data-item-id="6948"]').count()
    assert hearthstones > 0
    expect(page.locator("#character img.icon")).to_have_count(hearthstones)

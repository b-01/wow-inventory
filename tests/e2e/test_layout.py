"""The look: the dark theme, and pages that fit a phone screen."""

import re

from conftest import import_fixture, open_alpha, paste_and_import, serve_wowhead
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


def test_search_fits_a_phone(page: Page) -> None:
    page.set_viewport_size({"width": PHONE_WIDTH, "height": 740})
    page.goto("/")
    import_fixture(page)
    expect(page.locator("#overview")).to_be_visible()
    page.locator("#search-box").press_sequentially("leather")
    expect(page.locator(".result")).to_have_count(7)
    page.locator(".result summary").first.click()
    expect(page.locator(".result .places li").first).to_be_visible()
    assert page_width(page) <= PHONE_WIDTH

    # The box shares its row with Export (test_the_phone_header_takes_three_rows).
    box = page.locator("#search-box").bounding_box()
    assert box is not None
    assert box["x"] >= 0
    assert box["x"] + box["width"] <= PHONE_WIDTH
    assert box["width"] >= 150

    # Each result is one row: tile, then the name, then the total at the right edge.
    for summary in page.locator(".result summary").all():
        row = summary.bounding_box()
        tile = summary.locator(".slot").bounding_box()
        name = summary.locator(".item-name").bounding_box()
        total = summary.locator(".result-total").bounding_box()
        assert row is not None and tile is not None and name is not None and total is not None
        label = summary.text_content()
        assert tile["x"] + tile["width"] <= name["x"], label
        assert name["x"] + name["width"] <= total["x"], label
        assert abs(total["y"] - name["y"]) <= 12, label
        assert abs(total["x"] + total["width"] - (row["x"] + row["width"])) <= 1, label

    # The breakdown starts under the name.
    first = page.locator(".result").first
    name = first.locator(".item-name").bounding_box()
    place = first.locator(".places li").first.bounding_box()
    assert name is not None and place is not None
    assert abs(place["x"] - name["x"]) <= 2
    assert css(page, "#results", "list-style-type") == "none"


def test_a_pressed_chip_stands_out_without_colour(page: Page) -> None:
    """Pressed with the keyboard, so the mouse's hover border can't make the chips look alike."""
    page.goto("/")
    import_fixture(page)
    expect(page.locator("#overview")).to_be_visible()
    page.locator("#search-box").press_sequentially("leather")
    page.locator('#search-filters [data-kind="mail"]').focus()
    page.keyboard.press("Enter")
    expect(page.locator('#search-filters [data-kind="mail"]')).to_have_attribute(
        "aria-pressed", "true"
    )
    pressed = '#search-filters [data-kind="mail"]'
    other = '#search-filters [data-kind="bags"]'
    assert css(page, pressed, "border-top-color") == "rgb(212, 175, 55)"
    assert css(page, other, "border-top-color") != "rgb(212, 175, 55)"
    assert css(page, pressed, "background-color") != css(page, other, "background-color")
    assert css(page, '#search-filters [data-quality="3"]', "color") == "rgb(0, 112, 221)"


def inside(inner: FloatRect, outer: FloatRect) -> bool:
    return (
        inner["x"] >= outer["x"]
        and inner["y"] >= outer["y"]
        and inner["x"] + inner["width"] <= outer["x"] + outer["width"]
        and inner["y"] + inner["height"] <= outer["y"] + outer["height"]
    )


def test_icons_fill_their_tiles(page: Page) -> None:
    """The icon fills the tile inside its 2 px border, and the stack count stays inside."""
    serve_wowhead(page)
    page.goto("/")
    import_fixture(page)
    for width in (1280, PHONE_WIDTH):
        page.set_viewport_size({"width": width, "height": 740})
        page.goto("/#/char/Bravo%20Test-Testrealm/bags")
        tile = page.locator('#character [data-item-id="2589"]').first
        expect(tile.locator("img.icon")).to_be_visible()
        tile_box = tile.bounding_box()
        icon_box = tile.locator("img.icon").bounding_box()
        count_box = tile.locator(".count").bounding_box()
        assert tile_box is not None and icon_box is not None and count_box is not None
        assert inside(icon_box, tile_box), width
        assert icon_box["width"] >= tile_box["width"] - 4, width
        assert inside(count_box, tile_box), width


def test_results_hide_safaris_own_arrow(page: Page) -> None:
    """Results draw their own arrow, and Safari would add its marker next to it. Chromium keeps
    the rule in the style sheet but draws no such marker, so the rule itself is checked."""
    page.goto("/")
    found = page.evaluate(
        """() => [...document.styleSheets].flatMap(sheet => [...sheet.cssRules])
          .some(rule => rule.selectorText === ".result summary::-webkit-details-marker"
            && rule.style.display === "none")"""
    )
    assert found


def test_tiles_have_no_long_press_preview(page: Page) -> None:
    """Tiles are links, and a long press on a link in iPhone Safari shows a preview of the
    Wowhead page. Chromium drops -webkit-touch-callout from the style sheet it keeps, and
    Playwright's WebKit can't run on this machine, so the CSS file's text is checked."""
    page.goto("/")
    css: str = page.evaluate("fetch('css/style.css').then(answer => answer.text())")
    without_comments = re.sub(r"/\*.*?\*/", "", css, flags=re.DOTALL)
    rules = re.findall(r"([^{}]+)\{([^}]*)\}", without_comments)
    assert any(
        "a.slot" in [part.strip() for part in selectors.split(",")]
        and re.search(r"-webkit-touch-callout:\s*none\s*;", body)
        for selectors, body in rules
    )


PANEL = "rgb(23, 23, 29)"


def luminance(colour: str) -> float:
    """WCAG's relative luminance of an "rgb(r, g, b)" or "rgba(r, g, b, a)" string."""
    numbers = re.findall(r"[\d.]+", colour)
    channels = [float(value) / 255 for value in numbers[:3]]
    linear = [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in channels]
    return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2]


def contrast(a: str, b: str) -> float:
    """WCAG's contrast ratio, from 1 (the same) to 21 (black on white)."""
    lighter, darker = sorted((luminance(a), luminance(b)), reverse=True)
    return (lighter + 0.05) / (darker + 0.05)


def test_field_borders_stand_out(page: Page) -> None:
    """WCAG AA wants 3:1 for the edge of a control, against the panel and its own background."""
    controls: list[str] = []

    def check(selector: str) -> None:
        # A hovered button gets the gold border, so the mouse stays out of the way.
        page.mouse.move(0, 0)
        found = page.locator(selector)
        expect(found.first).to_be_attached()
        for control in found.all():
            border, background = control.evaluate(
                """element => {
                    const style = getComputedStyle(element);
                    return [style.borderTopColor, style.backgroundColor];
                }"""
            )
            assert contrast(border, PANEL) >= 3.0, f"{selector}: {border} on the panel"
            assert contrast(border, background) >= 3.0, f"{selector}: {border} on {background}"
        controls.append(selector)

    page.goto("/")
    for selector in ("#paste", "#import-paste", "#copy-path"):
        check(selector)
    import_fixture(page)
    for selector in ("#search-box", "#export"):
        check(selector)

    page.goto("/#/settings")
    for selector in ("#setting-bag-view", "#delete-all"):
        check(selector)

    page.goto(f"{ALPHA}/bags")
    check("#character button[data-view]")
    page.locator("#character .slot").first.click()
    check("#item-sheet button")
    page.keyboard.press("Escape")

    page.goto("/#/search?q=lin")
    check(".chip[aria-pressed='false']")
    check("#search-sort button[aria-pressed='false']")
    assert len(controls) == 11


def test_the_phone_header_takes_three_rows(page: Page) -> None:
    """Title, nav, then the search box and Export side by side, so the sticky header stays low."""
    page.set_viewport_size({"width": PHONE_WIDTH, "height": 740})
    page.goto("/")
    import_fixture(page)
    expect(page.locator("#overview")).to_be_visible()
    header = page.locator("header").bounding_box()
    box = page.locator("#search-box").bounding_box()
    export = page.locator("#export").bounding_box()
    assert header is not None and box is not None and export is not None
    assert header["height"] <= 125
    assert abs(box["y"] - export["y"]) <= 1
    assert box["x"] + box["width"] <= export["x"]
    assert box["width"] >= 150
    assert box["x"] >= 0
    assert export["x"] + export["width"] <= PHONE_WIDTH

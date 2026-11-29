"""The Equipped tab: the paper doll with 19 slots and the character in the centre."""

import re

from conftest import TAGGED, open_alpha, paste_and_import
from playwright.sync_api import Page, expect

LEFT = ["1", "2", "3", "15", "5", "4", "19", "9"]
RIGHT = ["10", "6", "7", "8", "11", "12", "13", "14"]
BOTTOM = ["16", "17", "18"]
# In Syndicator's file, Lua index 2 is slot 1 (Head) and Lua index 19 is slot 18 (Ranged).
BARE = 'SYNDICATOR_DATA = { Characters = { ["Bare-R"] = {} } }'
# Something worn in every slot. Item n is in slot n, at Lua index n + 1.
FULL = (
    'SYNDICATOR_DATA = { Characters = { ["Full-R"] = { equipped = { '
    + ", ".join(f"[{slot + 1}] = {{ itemID = {slot}, itemCount = 1 }}" for slot in range(1, 20))
    + " } } } }"
)
ODD = """SYNDICATOR_DATA = { Characters = { ["Odd-R"] = { equipped = {
  [2] = { itemID = 1, itemCount = 1 },
  [19] = { itemID = 2, itemCount = 200, quality = 9 } } } } }"""


def open_equipped(page: Page, text: str) -> None:
    """Pastes a file with one character and opens that character's Equipped tab."""
    page.goto("/#/import")
    paste_and_import(page, text)
    page.click(".character .name a")
    page.locator("#character-tabs a", has_text="Equipped").click()
    expect(page.locator("#paper-doll")).to_be_visible()


def test_the_equipped_tab_shows_the_paper_doll(page: Page) -> None:
    open_alpha(page)
    page.locator("#character-tabs a", has_text="Equipped").click()
    expect(page).to_have_url(re.compile(r"/equipped$"))
    expect(page.locator("#character-tabs a")).to_have_text(["Bags", "Bank", "Equipped", "Mail"])
    expect(page.locator("#character-tabs a[aria-current=page]")).to_have_text("Equipped")

    for column, slots in (("left", LEFT), ("right", RIGHT), ("bottom", BOTTOM)):
        equip_slots = page.locator(f"#paper-doll .doll-{column} .equip-slot")
        expect(equip_slots).to_have_count(len(slots))
        assert [equip_slots.nth(i).get_attribute("data-slot") for i in range(len(slots))] == slots

    expect(page.locator('[data-slot="1"] .slot')).to_have_attribute(
        "aria-label", "Head: 1× Defender's Leather Helm"
    )
    expect(page.locator('[data-slot="18"] .slot')).to_have_attribute(
        "aria-label", "Ranged: 1× Idol of Shifting Tides"
    )
    placeholders = page.locator("#paper-doll .placeholder")
    expect(placeholders).to_have_text(["Shirt", "Tabard", "Trinket 2", "Off Hand"])
    expect(placeholders.first).to_have_attribute("aria-label", "Shirt: empty")
    expect(placeholders.first).to_have_attribute("role", "img")
    expect(page.locator("#character .bag-view")).to_have_count(0)


def test_the_doll_centre_names_the_character(page: Page) -> None:
    open_alpha(page)
    page.locator("#character-tabs a", has_text="Equipped").click()
    expect(page.locator(".doll-centre p")).to_have_text(
        ["Alpha Test", "Night Elf", "Druid", "Guild One"]
    )
    expect(page.locator(".doll-name")).to_have_attribute("data-class", "DRUID")


def test_a_worn_item_opens_the_sheet(page: Page) -> None:
    open_alpha(page)
    page.locator("#character-tabs a", has_text="Equipped").click()
    page.get_by_role("button", name="Main Hand: 1× Mograine's Might").click()
    sheet = page.locator("#item-sheet")
    expect(sheet).to_be_visible()
    expect(sheet.locator(".places li")).to_have_text(["Alpha Test · Equipped: 1"])
    expect(sheet.locator(".total")).to_have_text("On the account: 1")


def test_nothing_worn_and_odd_items_still_show(page: Page) -> None:
    open_equipped(page, BARE)
    expect(page.locator("#paper-doll .placeholder")).to_have_count(19)
    expect(page.locator("#paper-doll [role=button]")).to_have_count(0)
    expect(page.locator(".doll-centre p")).to_have_text(["Bare"])
    expect(page.locator('#character [aria-label*="undefined"]')).to_have_count(0)

    open_equipped(page, ODD)
    head = page.locator('[data-slot="1"] .slot')
    expect(head).to_have_attribute("aria-label", "Head: 1× Item #1")
    expect(head).not_to_have_attribute("data-quality", re.compile(".*"))
    expect(page.locator('[data-slot="18"] .count')).to_have_text("200")
    expect(page.locator("#character")).not_to_contain_text("undefined")
    expect(page.locator('#character [aria-label*="undefined"]')).to_have_count(0)


def test_tab_goes_down_the_left_then_the_right_then_the_weapons(page: Page) -> None:
    open_equipped(page, FULL)
    expect(page.locator("#paper-doll [role=button]")).to_have_count(19)
    page.locator('[data-slot="1"] .slot').focus()
    order: list[str] = []
    for _ in range(19):
        order.append(page.evaluate("document.activeElement.closest('.equip-slot')?.dataset.slot"))
        page.keyboard.press("Tab")
    assert order == LEFT + RIGHT + BOTTOM


def test_text_from_the_file_stays_text_on_the_paper_doll(page: Page) -> None:
    open_equipped(page, TAGGED)
    expect(page.locator('[data-slot="1"] .slot')).to_have_attribute(
        "aria-label", "Head: 1× <i>x</i>"
    )
    expect(page.locator(".doll-centre p")).to_have_text(
        ["<b>n</b>", "<i>r</i>", "<b>c</b>", "<u>g</u>"]
    )
    expect(page.locator("#character b, #character i, #character u")).to_have_count(0)

"""The character page: bags, bank and mail, and how odd data and addresses are handled."""

import re
from datetime import UTC, datetime

from conftest import import_fixture, paste_and_import
from playwright.sync_api import Page, expect

ALPHA = "/#/char/Alpha%20Test-Testrealm"
DELTA = "/#/char/Delta%20Test-Testrealm"
BANK_MISSING = "Bank not recorded yet. Syndicator updates this when you open the bank."
NO_MAIL = "No mail recorded. Syndicator updates this when you open a mailbox."
ALPHA_BAGS = [
    "Backpack 20/20",
    "Bag 1 12/12",
    "Bag 2 2/10",
    "Bag 3 0/10",
    "Bag 4 1/10",
    "Reagent Bag 7/8",
    "Keyring 2/4",
]
TAGGED_LINK = "|cnIQ2:|Hitem:1::::::::|h[<i>x</i>]|h|r"
TAGGED = f"""SYNDICATOR_DATA = {{ Characters = {{ ["<b>n</b>-R"] = {{
  bags = {{ {{ {{ itemID = 1, itemCount = 1, itemLink = "{TAGGED_LINK}" }} }} }},
  bankTabs = {{ {{ name = "<u>t</u>", slots = {{ {{}} }} }} }},
  mail = {{ {{ itemID = 1, itemCount = 1, itemLink = "{TAGGED_LINK}" }} }} }} }} }}"""
ODD_ITEMS = """SYNDICATOR_DATA = { Characters = { ["Odd-R"] = {
  bags = { { { itemID = 1, itemCount = 1 },
             { itemID = 2, itemCount = 3, quality = 9, itemLink = "|h[]|h" } } },
  mail = { { itemID = 3, itemCount = 1 } } } } }"""


def open_alpha(page: Page) -> None:
    """Imports the fixture and opens Alpha's page from its card on the Overview."""
    page.goto("/")
    import_fixture(page)
    page.locator(".character .name a", has_text="Alpha Test").click()
    expect(page.locator("#character")).to_be_visible()


def group_headers(page: Page) -> list[str]:
    return page.locator("#character .group h3").all_text_contents()


def test_a_card_opens_the_bags(page: Page) -> None:
    open_alpha(page)
    expect(page).to_have_url(re.compile(r"#/char/Alpha%20Test-Testrealm/bags$"))
    expect(page.locator("#overview")).to_be_hidden()
    expect(page.locator("#character .name")).to_have_text("Alpha Test")
    expect(page.locator("#character-tabs a[aria-current=page]")).to_have_text("Bags")
    expect(page.locator("#character .group h3")).to_have_text(ALPHA_BAGS)
    slots = page.locator("#character .slot")
    expect(slots.first).to_have_attribute("aria-label", "1× Hearthstone")
    expect(slots.nth(5).locator(".count")).to_have_text("14")
    expect(slots.first.locator(".count")).to_have_count(0)


def test_combined_view_is_one_grid_and_is_saved(page: Page) -> None:
    """The keyring isn't bag space (b01), so it stays its own group after the combined bags."""
    open_alpha(page)
    expect(page.locator("button[data-view=separate]")).to_have_attribute("aria-pressed", "true")
    page.click("button[data-view=combined]")
    expect(page.locator("#character .group h3")).to_have_text(["Bags 42/70", "Keyring 2/4"])
    expect(page.locator("#character .slot")).to_have_count(74)
    expect(page.locator("button[data-view=combined]")).to_have_attribute("aria-pressed", "true")
    expect(page.locator("button[data-view=separate]")).to_have_attribute("aria-pressed", "false")

    page.goto("/#/settings")
    expect(page.locator("#setting-bag-view")).to_have_value("combined")


def test_bank_and_bank_not_recorded(page: Page) -> None:
    open_alpha(page)
    page.locator("#character-tabs a", has_text="Bank").click()
    expect(page).to_have_url(re.compile(r"/bank$"))
    expect(page.locator("#character .group h3")).to_have_text(["Tab 1 48/48", "Tab 2 7/10"])

    page.goto(f"{DELTA}/bank")
    expect(page.locator("#character .name")).to_have_text("Delta Test")
    expect(page.locator("#bank-missing")).to_have_text(BANK_MISSING)
    expect(page.locator("#character .group")).to_have_count(0)
    expect(page.locator("#character .bag-view")).to_have_count(0)


def test_mail_shows_items_and_time_left(page: Page) -> None:
    page.clock.set_fixed_time(datetime(2026, 11, 29, 10, 0, tzinfo=UTC))
    open_alpha(page)
    page.locator("#character-tabs a", has_text="Mail").click()
    expect(page.locator(".mail-item .item-name")).to_have_text(
        ["Tracker's Tunic of the Beast", "Heavy Leather"]
    )
    second = page.locator(".mail-item").nth(1)
    expect(second.locator(".mail-count")).to_have_text("×8")
    expect(second.locator(".time-left")).to_have_text("29 days left")
    expect(page.locator(".mail-item").first.locator(".mail-count")).to_have_count(0)

    page.goto(f"{DELTA}/mail")
    expect(page.locator("#character .name")).to_have_text("Delta Test")
    expect(page.locator("#no-mail")).to_have_text(NO_MAIL)


def test_text_from_the_file_stays_text_on_the_character_page(page: Page) -> None:
    page.goto("/")
    paste_and_import(page, TAGGED)
    page.click(".character .name a")
    expect(page.locator("#character .slot").first).to_have_attribute("aria-label", "1× <i>x</i>")

    page.locator("#character-tabs a", has_text="Bank").click()
    expect(page.locator("#character .group h3")).to_have_text(re.compile(r"^<u>t</u> "))

    page.locator("#character-tabs a", has_text="Mail").click()
    expect(page.locator(".mail-item .item-name")).to_have_text("<i>x</i>")
    expect(page.locator("#character b, #character i, #character u")).to_have_count(0)


def test_odd_character_ids_open_their_page(page: Page) -> None:
    page.goto("/")
    paste_and_import(page, 'SYNDICATOR_DATA = { Characters = { ["A/B?#%-R"] = {} } }')
    page.click(".character .name a")
    expect(page.locator("#character")).to_be_visible()
    expect(page.locator("#character .name")).to_have_text("A/B?#%")


def test_bad_character_addresses_show_something(page: Page) -> None:
    """Each address starts from Settings, so the Overview can't just be left over."""
    page.goto("/")
    import_fixture(page)
    for address in ("/#/char/Nobody-R/bags", "/#/char/%E0%A4%A/bags"):
        page.goto("/#/settings")
        expect(page.locator("#settings")).to_be_visible()
        page.goto(address)
        expect(page.locator("#overview")).to_be_visible()
        expect(page.locator("#settings")).to_be_hidden()

    page.goto("/#/settings")
    expect(page.locator("#settings")).to_be_visible()
    page.goto(f"{ALPHA}/equipped")
    expect(page.locator("#character")).to_be_visible()
    expect(page.locator("#character-tabs a[aria-current=page]")).to_have_text("Bags")


def test_odd_items_still_show(page: Page) -> None:
    page.goto("/")
    paste_and_import(page, ODD_ITEMS)
    page.click(".character .name a")
    slots = page.locator("#character .slot")
    expect(slots).to_have_count(2)
    expect(slots.first).to_be_visible()
    expect(slots.nth(1)).to_be_visible()
    expect(slots.first).to_have_attribute("aria-label", "1× Item #1")
    expect(slots.first).not_to_have_attribute("data-quality", re.compile(".*"))
    expect(slots.nth(1)).to_have_attribute("data-quality", "9")
    expect(page.locator("#character")).not_to_contain_text("undefined")

    page.locator("#character-tabs a", has_text="Mail").click()
    expect(page.locator(".mail-item")).to_have_count(1)
    expect(page.locator(".mail-item .time-left")).to_have_count(0)
    expect(page.locator("#character")).not_to_contain_text("undefined")

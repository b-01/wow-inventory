"""The Overview: account total, character cards, sorting and the settings that change it."""

import re

from conftest import import_fixture, paste_and_import
from playwright.sync_api import Page, expect

FIXTURE_BY_GOLD = ["Alpha Test", "Charlie Test", "Bravo Test", "Delta Test"]
EMPTY_TEXT = (
    "No characters to show. "
    "Characters hidden in Syndicator appear when you turn them on in Settings."
)
SHOWN_AND_HIDDEN = """SYNDICATOR_DATA = { Characters = {
  ["Shown-R"] = { money = 10000, details = { character = "Shown", realm = "R" } },
  ["Hid-R"] = { money = 20000, details = { character = "Hid", realm = "R",
    show = { inventory = false } } } },
  Guilds = { ["G-R"] = { money = 50000, details = { guild = "G", realm = "R" } } } }"""


def names(page: Page) -> list[str]:
    return page.locator(".character .name").all_text_contents()


def test_overview_shows_every_character_sorted_by_gold(page: Page) -> None:
    page.goto("/")
    import_fixture(page)
    expect(page.locator(".character .name")).to_have_text(FIXTURE_BY_GOLD)
    expect(page.locator("#account-total")).to_have_text("103g 40s 32c")
    expect(page.locator("#total-label")).to_have_text("Account total")

    first = page.locator(".character").first
    expect(first.locator(".name")).to_have_attribute("data-class", "DRUID")
    expect(first.locator(".details")).to_have_text("Druid · Night Elf")
    expect(first.locator(".faction")).to_have_text("Alliance")
    expect(first.locator(".gold")).to_have_text("97g 58s 29c")
    expect(first.locator(".bags")).to_have_text("Bags 42/70")
    expect(first.locator(".bank")).to_have_text("Bank 55/58")

    expect(page.locator(".character").last.locator(".bank")).to_have_text("Bank not recorded")
    expect(page.locator("#guilds li")).to_have_text("Guild One 0c")


def test_overview_sorts_by_name_and_keeps_it_after_a_reload(page: Page) -> None:
    page.goto("/")
    import_fixture(page)
    page.click("#sort a:text-is('name')")
    by_name = ["Alpha Test", "Bravo Test", "Charlie Test", "Delta Test"]
    expect(page.locator(".character .name")).to_have_text(by_name)
    expect(page).to_have_url(re.compile(r"#/\?sort=name$"))

    page.reload()
    expect(page.locator(".character .name")).to_have_text(by_name)


def test_hidden_characters_and_guild_gold_follow_the_settings(page: Page) -> None:
    page.goto("/#/import")
    paste_and_import(page, SHOWN_AND_HIDDEN)
    expect(page.locator(".character .name")).to_have_text(["Shown"])
    expect(page.locator("#account-total")).to_have_text("1g")
    expect(page.locator("#guilds li")).to_have_text("G 5g")

    page.goto("/#/settings")
    page.check("#setting-guild-gold")
    page.goto("/#/")
    expect(page.locator("#account-total")).to_have_text("6g")
    expect(page.locator("#total-label")).to_have_text("Account total, with guild gold")

    page.goto("/#/settings")
    page.check("#setting-show-hidden")
    page.goto("/#/")
    expect(page.locator(".character .name")).to_have_text(["Hid", "Shown"])
    hidden_tag = page.locator(".character").first.locator(".hidden-tag")
    expect(hidden_tag).to_have_text("Hidden in Syndicator")
    expect(page.locator("#account-total")).to_have_text("8g")

    page.reload()
    expect(page.locator("#account-total")).to_have_text("8g")


def test_cards_link_to_character_pages(page: Page) -> None:
    page.goto("/")
    import_fixture(page)
    links = page.locator(".character .name a")
    expect(links).to_have_text(FIXTURE_BY_GOLD)
    hrefs = [links.nth(i).get_attribute("href") for i in range(4)]
    assert hrefs == [
        "#/char/Alpha%20Test-Testrealm/bags",
        "#/char/Charlie%20Test-Testrealm/bags",
        "#/char/Bravo%20Test-Testrealm/bags",
        "#/char/Delta%20Test-Testrealm/bags",
    ]
    expect(page.locator(".guild-name a")).to_have_count(0)


def test_no_characters_to_show(page: Page) -> None:
    page.goto("/")
    paste_and_import(
        page,
        'SYNDICATOR_DATA = { Characters = { ["Hid-R"] = '
        "{ details = { show = { inventory = false } } } } }",
    )
    expect(page.locator("#no-characters")).to_have_text(EMPTY_TEXT)
    expect(page.locator("#characters li")).to_have_count(0)


def test_text_from_the_file_stays_text_on_the_overview(page: Page) -> None:
    page.goto("/")
    paste_and_import(
        page,
        'SYNDICATOR_DATA = { Characters = { ["<b>n</b>-R"] = '
        '{ details = { race = "<u>r</u>", faction = "<i>f</i>" } } }, '
        'Guilds = { ["<b>g</b>-R"] = {} } }',
    )
    expect(page.locator(".character .name")).to_have_text("<b>n</b>")
    expect(page.locator(".character .details")).to_have_text("<u>r</u>")
    expect(page.locator(".character .faction")).to_have_text("<i>f</i>")
    expect(page.locator(".guild-name")).to_have_text("<b>g</b>")
    expect(page.locator("#overview b, #overview i, #overview u")).to_have_count(0)


def test_a_character_without_details_still_shows(page: Page) -> None:
    page.goto("/")
    paste_and_import(page, 'SYNDICATOR_DATA = { Characters = { ["Solo-R"] = {} } }')
    card = page.locator(".character")
    expect(card.locator(".name")).to_have_text("Solo")
    expect(card.locator(".details")).to_have_count(0)
    expect(card.locator(".faction")).to_have_count(0)
    expect(card.locator(".gold")).to_have_text("0c")
    expect(card.locator(".bags")).to_have_text("Bags 0/0")
    expect(card.locator(".bank")).to_have_text("Bank not recorded")
    expect(page.locator("#overview")).not_to_contain_text("undefined")

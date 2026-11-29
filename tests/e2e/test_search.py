"""Search: the box in the header, grouped results, their breakdown and the search address."""

import re

from conftest import TAGGED, TAGGED_LINK, import_fixture, paste_and_import
from playwright.sync_api import Locator, Page, expect

LINEN = ["Heavy Linen Gloves", "Linen Cloth", "Red Linen Bag"]
HINT = "Search all characters, e.g. 'linen'"
LEATHER_RARE = ["Defender's Leather Helm", "Toughened Leather Gloves", "Warden's Leather Belt"]
GUILD_LINEN = """SYNDICATOR_DATA = { Characters = { ["A-R"] = {} }, Guilds = { ["G-R"] = {
  details = { guild = "G" }, bank = { { name = "Mats", slots = {
  { itemID = 2589, itemCount = 20, itemLink = "|cnIQ1:|Hitem:2589::::::::|h[Linen Cloth]|h|r" }
} } } } } }"""

# A guild bank whose guild and tab names look like HTML, holding the tagged item.
TAGGED_GUILD = f"""SYNDICATOR_DATA = {{ Characters = {{ ["A-R"] = {{}} }},
  Guilds = {{ ["<u>g</u>-R"] = {{ details = {{ guild = "<u>g</u>" }}, bank = {{
  {{ name = "<u>t</u>", slots = {{ {{ itemID = 1, itemCount = 1, itemLink = "{TAGGED_LINK}" }} }} }}
}} }} }} }}"""


def search(page: Page, text: str, delay: float = 0) -> None:
    """Types into the search box key by key. Without a delay all keys land within one wait."""
    page.locator("#search-box").press_sequentially(text, delay=delay)


def result_names(page: Page) -> list[str]:
    return page.locator(".result .item-name").all_text_contents()


def chip(page: Page, row: str, name: str) -> Locator:
    """A chip in the "Places" or "Quality" row."""
    return page.get_by_role("group", name=row).get_by_role("button", name=name, exact=True)


def chips(page: Page, row: str) -> Locator:
    return page.get_by_role("group", name=row).get_by_role("button")


def start_with_fixture(page: Page) -> None:
    page.goto("/")
    import_fixture(page)
    expect(page.locator("#overview")).to_be_visible()


def test_typing_shows_grouped_results(page: Page) -> None:
    start_with_fixture(page)
    search(page, "linen")
    expect(page).to_have_url(re.compile(r"#/search\?q=linen$"))
    expect(page.locator("#search")).to_be_visible()
    expect(page.locator(".result .item-name")).to_have_text(LINEN)
    expect(page.locator(".result-total")).to_have_text(["×1", "×51", "×2"])
    expect(page.locator("#search-status")).to_have_text("3 items")


def test_a_result_opens_its_breakdown(page: Page) -> None:
    start_with_fixture(page)
    search(page, "linen")
    cloth = page.locator(".result", has_text="Linen Cloth")
    cloth.locator("summary").click()
    expect(cloth.locator(".places li")).to_have_text(
        ["Bravo Test · Bags: 37", "Delta Test · Bags: 14"]
    )

    page.locator("#search-box").fill("")
    search(page, "hearth")
    expect(page.locator("#search-status")).to_have_text("1 item")


def test_typing_adds_one_history_entry(page: Page) -> None:
    start_with_fixture(page)
    search(page, "linen")
    expect(page.locator(".result .item-name")).to_have_text(LINEN)
    # A second search on the search page replaces the address instead of adding to history.
    search(page, " cloth")
    expect(page.locator(".result .item-name")).to_have_text(["Linen Cloth"])
    page.go_back()
    expect(page.locator("#overview")).to_be_visible()
    expect(page.locator("#search-box")).to_have_value("")


def test_the_box_keeps_its_text_and_focus(page: Page) -> None:
    start_with_fixture(page)
    search(page, "lin")
    # "lin" is also in "Healing" and "Berylline".
    expect(page.locator(".result")).to_have_count(8)
    # Slower than the 150 ms wait, so the results redraw between keys, as for a person typing.
    search(page, "en cloth", delay=200)
    expect(page.locator(".result .item-name")).to_have_text(["Linen Cloth"])
    box = page.locator("#search-box")
    expect(box).to_have_value("linen cloth")
    expect(box).to_be_focused()


def test_hint_and_nothing_found(page: Page) -> None:
    start_with_fixture(page)
    page.goto("/#/settings")
    expect(page.locator("#settings")).to_be_visible()
    page.goto("/#/search")
    expect(page.locator("#search")).to_be_visible()
    expect(page.locator("#search-status")).to_have_text(HINT)
    expect(page.locator(".result")).to_have_count(0)
    expect(page.locator("#search-filters")).to_have_count(0)

    search(page, "zzz")
    expect(page.locator("#search-status")).to_have_text('Nothing found for "zzz".')


def test_id_search_and_enter(page: Page) -> None:
    start_with_fixture(page)
    search(page, "id:2589")
    page.locator("#search-box").press("Enter")
    expect(page.locator(".result .item-name")).to_have_text(["Linen Cloth"])
    expect(page.locator("#search-box")).not_to_be_focused()


def test_a_search_address_survives_a_reload(page: Page) -> None:
    start_with_fixture(page)
    page.goto("/#/settings")
    expect(page.locator("#settings")).to_be_visible()
    page.goto("/#/search?q=hearth")
    expect(page.locator("#search-box")).to_have_value("hearth")
    expect(page.locator(".result .item-name")).to_have_text(["Hearthstone"])

    page.reload()
    expect(page.locator("#search-box")).to_have_value("hearth")
    expect(page.locator(".result .item-name")).to_have_text(["Hearthstone"])


def test_text_from_the_file_stays_text_in_results(page: Page) -> None:
    page.goto("/")
    paste_and_import(page, TAGGED)
    expect(page.locator("#overview")).to_be_visible()
    search(page, "<i>")
    expect(page.locator(".result .item-name")).to_have_text(["<i>x</i>"])
    page.locator(".result summary").click()
    expect(page.locator(".result .places li").first).to_contain_text("<b>n</b> · Bags: 1")
    expect(page.locator("#search b, #search i, #search u")).to_have_count(0)

    page.goto("/#/import")
    paste_and_import(page, TAGGED_GUILD)
    expect(page.locator("#overview")).to_be_visible()
    search(page, "<i>")
    page.locator(".result summary").click()
    expect(page.locator(".result .places li")).to_have_text(["<u>g</u> · Guild bank: <u>t</u>: 1"])
    expect(page.locator("#search b, #search i, #search u")).to_have_count(0)


def test_delete_all_data_empties_the_search(page: Page) -> None:
    start_with_fixture(page)
    search(page, "linen")
    expect(page.locator(".result")).to_have_count(3)

    page.click("#nav a[href='#/settings']")
    page.once("dialog", lambda dialog: dialog.accept())
    page.click("#delete-all")
    expect(page.locator("#notice")).to_have_text("All data deleted.")
    expect(page.locator("#search")).to_be_attached()
    expect(page.locator("#search")).not_to_contain_text("Linen")
    expect(page.locator("#search-box")).to_have_value("")
    expect(page.locator("#search-form")).to_be_attached()
    expect(page.locator("#search-form")).to_be_hidden()


def test_no_data_hides_the_search_box(page: Page) -> None:
    page.goto("/")
    expect(page.locator("#search-form")).to_be_attached()
    expect(page.locator("#search-form")).to_be_hidden()

    page.goto("/#/search?q=x")
    expect(page.locator("#import")).to_be_visible()


def test_place_chips_filter_the_results(page: Page) -> None:
    start_with_fixture(page)
    search(page, "linen")
    expect(chips(page, "Places")).to_have_text(["Bags", "Bank", "Equipped", "Mail"])
    for index in range(4):
        expect(chips(page, "Places").nth(index)).to_have_attribute("aria-pressed", "false")

    chip(page, "Places", "Bank").click()
    expect(page.locator(".result .item-name")).to_have_text(["Red Linen Bag"])
    expect(chip(page, "Places", "Bank")).to_have_attribute("aria-pressed", "true")
    expect(page).to_have_url(re.compile(r"in=bank"))

    chip(page, "Places", "Equipped").click()
    expect(page.locator(".result .item-name")).to_have_text(["Heavy Linen Gloves", "Red Linen Bag"])

    chip(page, "Places", "Bank").click()
    expect(page.locator(".result .item-name")).to_have_text(["Heavy Linen Gloves"])


def test_filters_change_the_totals(page: Page) -> None:
    start_with_fixture(page)
    search(page, "leather")
    chip(page, "Places", "Mail").click()
    expect(page.locator(".result .item-name")).to_have_text(["Heavy Leather"])
    expect(page.locator(".result-total")).to_have_text(["×8"])
    page.locator(".result summary").click()
    expect(page.locator(".result .places li")).to_have_text(["Alpha Test · Mail: 8"])


def test_quality_chips_filter_the_results(page: Page) -> None:
    start_with_fixture(page)
    search(page, "leather")
    expect(chips(page, "Quality")).to_have_text(["Poor", "Common", "Uncommon", "Rare"])

    chip(page, "Quality", "Rare").click()
    expect(page.locator(".result .item-name")).to_have_text(LEATHER_RARE)

    chip(page, "Quality", "Poor").click()
    expect(page.locator(".result .item-name")).to_have_text(
        [
            "Defender's Leather Helm",
            "Ragged Leather Gloves",
            "Toughened Leather Gloves",
            "Warden's Leather Belt",
        ]
    )


def test_sort_by_total(page: Page) -> None:
    start_with_fixture(page)
    search(page, "leather")
    page.get_by_role("button", name="Total", exact=True).click()
    expect(page.locator(".result .item-name")).to_have_text(
        [
            "Heavy Leather",
            "Thick Leather",
            "Pristine Leather",
            "Defender's Leather Helm",
            "Ragged Leather Gloves",
            "Toughened Leather Gloves",
            "Warden's Leather Belt",
        ]
    )
    expect(page.get_by_role("button", name="Total", exact=True)).to_have_attribute(
        "aria-pressed", "true"
    )
    expect(page.get_by_role("button", name="Name", exact=True)).to_have_attribute(
        "aria-pressed", "false"
    )


def test_chips_keep_the_focus_and_add_no_history(page: Page) -> None:
    start_with_fixture(page)
    search(page, "linen")
    chip(page, "Places", "Bank").focus()
    page.keyboard.press("Enter")
    expect(chip(page, "Places", "Bank")).to_have_attribute("aria-pressed", "true")
    expect(chip(page, "Places", "Bank")).to_be_focused()

    page.get_by_role("button", name="Total", exact=True).focus()
    page.keyboard.press("Enter")
    expect(page.get_by_role("button", name="Total", exact=True)).to_have_attribute(
        "aria-pressed", "true"
    )
    expect(page.get_by_role("button", name="Total", exact=True)).to_be_focused()

    page.go_back()
    expect(page.locator("#overview")).to_be_visible()


def test_a_pressed_chip_always_shows(page: Page) -> None:
    start_with_fixture(page)
    page.goto("/#/settings")
    expect(page.locator("#settings")).to_be_visible()
    page.goto("/#/search?q=linen&in=guild")
    guild = chip(page, "Places", "Guild bank")
    expect(guild).to_have_attribute("aria-pressed", "true")
    expect(page.locator("#search-status")).to_have_text('Nothing found for "linen".')

    guild.click()
    expect(page.locator(".result")).to_have_count(3)
    expect(chip(page, "Places", "Guild bank")).to_have_count(0)


def test_guild_bank_items_are_found(page: Page) -> None:
    page.goto("/")
    paste_and_import(page, GUILD_LINEN)
    expect(page.locator("#overview")).to_be_visible()
    search(page, "linen")
    page.locator(".result summary").click()
    expect(page.locator(".result .places li")).to_have_text(["G · Guild bank: Mats: 20"])
    expect(chip(page, "Places", "Guild bank")).to_be_visible()


def test_an_emptied_box_on_another_page_opens_nothing(page: Page) -> None:
    """Typing a letter and deleting it, or Enter in an empty box, leaves the page alone."""
    start_with_fixture(page)
    entries = page.evaluate("history.length")
    box = page.locator("#search-box")
    box.press_sequentially("x")
    box.press("Backspace")
    page.wait_for_timeout(300)  # longer than the 150 ms wait
    box.press("Enter")
    page.wait_for_timeout(300)
    expect(page).to_have_url(re.compile(r"#/$"))
    expect(page.locator("#overview")).to_be_visible()
    assert page.evaluate("history.length") == entries


def test_open_breakdowns_stay_open(page: Page) -> None:
    """A chip, the sort, typing or Enter draws the results again; open breakdowns stay open."""
    start_with_fixture(page)
    search(page, "linen")
    expect(page.locator(".result .item-name")).to_have_text(LINEN)
    cloth = page.locator(".result", has_text="Linen Cloth")
    cloth.locator("summary").click()
    expect(cloth.locator(".places li").first).to_be_visible()

    def still_open() -> None:
        expect(cloth.locator("details")).to_have_attribute("open", "")
        expect(cloth.locator(".places li").first).to_be_visible()
        expect(page.locator(".result details[open]")).to_have_count(1)

    page.locator('#search-sort [data-sort="total"]').click()
    expect(page.locator('#search-sort [data-sort="total"]')).to_have_attribute(
        "aria-pressed", "true"
    )
    still_open()
    chip(page, "Places", "Bags").click()
    expect(chip(page, "Places", "Bags")).to_have_attribute("aria-pressed", "true")
    still_open()
    page.locator("#search-box").press("End")
    search(page, " c", delay=200)
    expect(page.locator(".result .item-name")).to_have_text(["Linen Cloth"])
    still_open()
    page.locator("#search-box").press("Enter")
    still_open()


def test_breakdowns_are_built_when_opened(page: Page) -> None:
    """A big account has thousands of breakdown lines, so only an opened result builds its own."""
    start_with_fixture(page)
    search(page, "e")
    expect(page.locator("#search-status")).not_to_have_text(HINT)
    expect(page.locator(".result").nth(5)).to_be_visible()
    expect(page.locator(".result .places li")).to_have_count(0)
    first = page.locator(".result").first
    first.locator("summary").click()
    expect(first.locator(".places li").first).to_be_visible()
    expect(page.locator(".result .places li")).to_have_count(first.locator(".places li").count())

    # A redraw shows the open breakdown's lines at once, not only after its toggle event.
    lines_right_after_redraw = page.evaluate(
        """() => {
          document.querySelector('#search-sort [data-sort="total"]').click();
          return document.querySelector(".result details[open] .places").childElementCount;
        }"""
    )
    assert lines_right_after_redraw > 0

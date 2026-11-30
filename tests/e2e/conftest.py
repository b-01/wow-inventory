"""Shared setup for the end-to-end tests.

Serves the repo on localhost for the whole test run, and fixes the browser's language and time
zone so dates look the same on every machine. Wowhead is blocked in every test not marked `live`
(spec §11's "network blocked" case); `serve_wowhead` replays real answers saved from Wowhead.
"""

import functools
import http.server
import re
import struct
import threading
import zlib
from collections.abc import Iterator
from pathlib import Path
from typing import Any

import pytest
from playwright.sync_api import Browser, BrowserContext, Page, Route, expect

REPO_ROOT = Path(__file__).resolve().parents[2]
FIXTURE = REPO_ROOT / "tests/fixtures/sample-anon.lua"
WOWHEAD_ANSWERS = REPO_ROOT / "tests/fixtures/wowhead"
WOWHEAD_HOSTS = re.compile(r"^https?://([^/]*\.)?(wowhead\.com|zamimg\.com)(:\d+)?/")
# Item data, with or without the bonus IDs and the enchant that the item sheet adds for the stats.
ITEM_DATA = re.compile(
    r"^https://nether\.wowhead\.com/tooltip/item/(\d+)\?dataEnv=16&locale=0"
    r"((?:&bonus=[\d:]+)?(?:&ench=\d+)?)$"
)
ICONS = re.compile(r"^https://wow\.zamimg\.com/images/wow/icons/(small|medium|large)/[\w-]+\.jpg$")
FIXTURE_SUMMARY = "4 characters · 1 guild · 210 item stacks · 103g 40s 32c"
# Text from the file that looks like HTML: the guild, race and class, an item name in the bags,
# the head slot and the mail, and a bank tab name.
TAGGED_LINK = "|cnIQ2:|Hitem:1::::::::|h[<i>x</i>]|h|r"
TAGGED = f"""SYNDICATOR_DATA = {{ Characters = {{ ["<b>n</b>-R"] = {{
  details = {{ guild = "<u>g</u>-R", race = "<i>r</i>", className = "<b>c</b>" }},
  bags = {{ {{ {{ itemID = 1, itemCount = 1, itemLink = "{TAGGED_LINK}" }} }} }},
  equipped = {{ [2] = {{ itemID = 1, itemCount = 1, itemLink = "{TAGGED_LINK}" }} }},
  bankTabs = {{ {{ name = "<u>t</u>", slots = {{ {{}} }} }} }},
  mail = {{ {{ itemID = 1, itemCount = 1, itemLink = "{TAGGED_LINK}" }} }} }} }} }}"""
# Items without a name or quality, and with a quality the site doesn't know.
ODD_ITEMS = """SYNDICATOR_DATA = { Characters = { ["Odd-R"] = {
  bags = { { { itemID = 1, itemCount = 1 },
             { itemID = 2, itemCount = 3, quality = 9, itemLink = "|h[]|h" } } },
  mail = { { itemID = 3, itemCount = 1 } } } } }"""


def fixture_text() -> str:
    """The fixture as text. read_text() would turn its CRLF line breaks into LF."""
    return FIXTURE.read_bytes().decode("utf-8")


def import_fixture(page: Page) -> None:
    """Imports the fixture through the file picker and waits until it is shown."""
    page.set_input_files("#file-input", FIXTURE)
    expect(page.locator("#summary")).to_have_text(FIXTURE_SUMMARY)


def open_alpha(page: Page) -> None:
    """Imports the fixture and opens Alpha's page from its card on the Overview."""
    page.goto("/")
    import_fixture(page)
    page.locator(".character .name a", has_text="Alpha Test").click()
    expect(page.locator("#character")).to_be_visible()


def paste_and_import(page: Page, text: str) -> None:
    """Pastes the text the way a person does, through the clipboard, and clicks Import.

    page.fill() would be simpler, but Chromium takes about 47 seconds to type the 83 KB fixture
    into a text box that way. A real paste takes well under a second.
    """
    page.context.grant_permissions(["clipboard-read", "clipboard-write"])
    page.evaluate("text => navigator.clipboard.writeText(text)", text)
    page.fill("#paste", "")
    page.focus("#paste")
    page.keyboard.press("ControlOrMeta+V")
    page.click("#import-paste")


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, format: str, *args: object) -> None:
        pass  # keep the test output free of request logs


@pytest.fixture(scope="session")
def base_url() -> Iterator[str]:
    """Overrides pytest-base-url: page.goto("/") opens the repo served on a free port."""
    handler = functools.partial(QuietHandler, directory=str(REPO_ROOT))
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    yield f"http://127.0.0.1:{server.server_port}/"
    server.shutdown()


@pytest.fixture(scope="session")
def browser_context_args(browser_context_args: dict[str, Any]) -> dict[str, Any]:
    return {**browser_context_args, "locale": "en-US", "timezone_id": "UTC"}


def block_wowhead(context: BrowserContext) -> None:
    """Every request to Wowhead's hosts fails, as if the network were blocked."""
    context.route(WOWHEAD_HOSTS, lambda route: route.abort())


@pytest.fixture(autouse=True)
def no_wowhead(request: pytest.FixtureRequest, context: BrowserContext) -> None:
    if request.node.get_closest_marker("live") is None:
        block_wowhead(context)


def new_context(
    browser: Browser, browser_context_args: dict[str, Any], **options: Any
) -> BrowserContext:
    """A second browser for a test, with the usual settings and Wowhead blocked like the first."""
    context = browser.new_context(**browser_context_args, **options)
    block_wowhead(context)
    return context


def blank_icon() -> bytes:
    """A 2 × 2 grey PNG, made here so that no image from Wowhead goes into the repo (spec §6.10)."""

    def chunk(kind: bytes, data: bytes) -> bytes:
        body = kind + data
        return struct.pack(">I", len(data)) + body + struct.pack(">I", zlib.crc32(body))

    header = struct.pack(">IIBBBBB", 2, 2, 8, 0, 0, 0, 0)
    pixels = zlib.compress(b"\x00\x80\x80" * 2)
    return (
        b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", header) + chunk(b"IDAT", pixels) + chunk(b"IEND", b"")
    )


def serve_wowhead(page: Page) -> list[int]:
    """Answers item data with the answers saved in tests/fixtures/wowhead/ (a 404 for any other
    item) and icons with a test image. An address with `&bonus=12752&ench=8487` gets the file
    `<item ID>-bonus-12752-ench-8487.json`. The tooltip script stays blocked. Page routes are
    tried before the context's, so these win over the block.

    Returns the item IDs asked for, in order; the list grows while the test runs.
    """
    asked: list[int] = []
    cors = {"access-control-allow-origin": "*"}

    def item_data(route: Route) -> None:
        match = ITEM_DATA.match(route.request.url)
        assert match is not None
        item_id = int(match.group(1))
        asked.append(item_id)
        extras = re.sub(r"[&=:]", "-", match.group(2))
        answer = WOWHEAD_ANSWERS / f"{item_id}{extras}.json"
        if answer.exists():
            route.fulfill(
                status=200, headers=cors, content_type="application/json", body=answer.read_text()
            )
        else:
            route.fulfill(
                status=404,
                headers=cors,
                content_type="application/json",
                body=(WOWHEAD_ANSWERS / "unknown.json").read_text(),
            )

    image = blank_icon()
    page.route(ITEM_DATA, item_data)
    page.route(ICONS, lambda route: route.fulfill(status=200, content_type="image/png", body=image))
    return asked

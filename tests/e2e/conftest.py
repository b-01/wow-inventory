"""Shared setup for the end-to-end tests.

Serves the repo on localhost for the whole test run, and fixes the browser's language and time
zone so dates look the same on every machine.
"""

import functools
import http.server
import threading
from collections.abc import Iterator
from pathlib import Path
from typing import Any

import pytest
from playwright.sync_api import Page, expect

REPO_ROOT = Path(__file__).resolve().parents[2]
FIXTURE = REPO_ROOT / "tests/fixtures/sample-anon.lua"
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

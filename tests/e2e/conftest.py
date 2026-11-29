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

REPO_ROOT = Path(__file__).resolve().parents[2]
FIXTURE = REPO_ROOT / "tests/fixtures/sample-anon.lua"
FIXTURE_SUMMARY = "4 characters · 1 guild · 210 item stacks · 103g 40s 32c"


def fixture_text() -> str:
    """The fixture as text. read_text() would turn its CRLF line breaks into LF."""
    return FIXTURE.read_bytes().decode("utf-8")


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

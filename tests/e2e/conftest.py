from __future__ import annotations

import functools
import sys
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any

import pytest
from playwright.sync_api import Browser, Page, Playwright, sync_playwright

_E2E_DIR = str(Path(__file__).resolve().parent)
if _E2E_DIR not in sys.path:
    sys.path.insert(0, _E2E_DIR)

from helpers import (  # noqa: E402
    CORS_HEADERS,
    FIXTURES_DIR,
    block_cdns,
    get_collectors,
    install_github_routes,
    load_fixture,
    register_page_collectors,
    resolve_base_dir,
    stub_cdns_empty,
)


def pytest_configure(config: pytest.Config) -> None:
    config.addinivalue_line(
        "markers",
        "live: tests that make real network calls to api.github.com (deselect with -m 'not live')",
    )


class QuietStaticHandler(SimpleHTTPRequestHandler):
    extensions_map = {
        **SimpleHTTPRequestHandler.extensions_map,
        "": "application/octet-stream",
        ".html": "text/html; charset=utf-8",
        ".htm": "text/html; charset=utf-8",
        ".js": "application/javascript; charset=utf-8",
        ".mjs": "application/javascript; charset=utf-8",
        ".css": "text/css; charset=utf-8",
        ".json": "application/json; charset=utf-8",
        ".svg": "image/svg+xml",
        ".png": "image/png",
        ".ico": "image/x-icon",
    }

    def end_headers(self) -> None:
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_message(self, format: str, *args: Any) -> None:  # noqa: A002
        return


@pytest.fixture(scope="session")
def static_server_url() -> str:
    base_dir = resolve_base_dir()
    handler_cls = functools.partial(QuietStaticHandler, directory=str(base_dir))
    server = ThreadingHTTPServer(("127.0.0.1", 0), handler_cls)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    host, port = server.server_address
    try:
        yield f"http://{host}:{port}"
    finally:
        server.shutdown()
        server.server_close()


@pytest.fixture(scope="session")
def pw_instance() -> Playwright:
    with sync_playwright() as p:
        yield p


@pytest.fixture(scope="session")
def pw_browser(pw_instance: Playwright) -> Browser:
    browser = pw_instance.chromium.launch(headless=True)
    try:
        yield browser
    finally:
        browser.close()


@pytest.fixture
def app_page(pw_browser: Browser) -> Page:
    context = pw_browser.new_context(viewport={"width": 1280, "height": 900})
    page = context.new_page()
    page.add_init_script(
        """
        window.__xss = undefined;
        window.__xssTriggered = [];
        """
    )
    collectors: dict[str, list[str]] = {
        "page_errors": [],
        "console_errors": [],
        "dialogs": [],
    }
    register_page_collectors(page, collectors)

    def _on_page_error(exc: Any) -> None:
        collectors["page_errors"].append(str(exc))

    def _on_console(msg: Any) -> None:
        if msg.type == "error":
            collectors["console_errors"].append(msg.text)

    def _on_dialog(dialog: Any) -> None:
        collectors["dialogs"].append(dialog.message)
        collectors["page_errors"].append(f"Unexpected dialog: {dialog.message}")
        dialog.dismiss()

    page.on("pageerror", _on_page_error)
    page.on("console", _on_console)
    page.on("dialog", _on_dialog)

    try:
        yield page
    finally:
        context.close()


@pytest.fixture(scope="session")
def errors_fixture() -> dict[str, Any]:
    return load_fixture("errors.json")


__all__ = [
    "CORS_HEADERS",
    "FIXTURES_DIR",
    "QuietStaticHandler",
    "app_page",
    "block_cdns",
    "errors_fixture",
    "get_collectors",
    "install_github_routes",
    "load_fixture",
    "pw_browser",
    "pw_instance",
    "resolve_base_dir",
    "static_server_url",
    "stub_cdns_empty",
]

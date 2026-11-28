from __future__ import annotations

import os

import pytest
from playwright.sync_api import Page

from helpers import (
    S,
    assert_dom_xss_clean,
    assert_no_bad_literals,
    assert_no_runtime_errors,
    close_repo_drawer,
    get_repo_count_number,
    get_repo_items,
    get_select_options,
    get_visual_state,
    is_drawer_visible,
    open_app,
    open_repo_drawer,
    submit_profile,
    wait_for_status,
)


def _optional_live_token() -> str | None:
    tok = os.environ.get("GITHUB_TEST_TOKEN", "").strip()
    return tok or None


@pytest.mark.live
def test_t4_live_profile_htl2910(app_page: Page, static_server_url: str) -> None:
    open_app(app_page, static_server_url)
    submit_profile(
        app_page,
        "HTL2910",
        token=_optional_live_token(),
        expect_state="success",
        timeout=25000,
    )

    assert app_page.locator(S.PROFILE_SECTION).is_visible()
    assert "htl2910" in app_page.locator(S.PROFILE_HANDLE).inner_text().lower()
    assert app_page.locator(S.PROFILE_ARCHETYPE).inner_text().strip() != ""
    assert app_page.locator(S.PROFILE_SUMMARY).inner_text().strip() != ""
    assert get_repo_count_number(app_page) > 0
    assert get_repo_items(app_page).count() > 0

    for sel in (S.DOMAIN_CHART, S.LANGUAGE_CHART, S.KNOWLEDGE_GRAPH):
        st = get_visual_state(app_page, sel)
        assert st["exists"]
        assert (
            (st["selfVisible"] and st["width"] > 0 and st["height"] > 0)
            or (st["parentWidth"] > 0 and st["parentHeight"] > 0 and len(st["text"]) > 0)
        ), f"Expected non-zero rendered dimensions or visible fallback for {sel}: {st}"

    assert_no_bad_literals(app_page.locator(S.PROFILE_SECTION).inner_text())
    assert_dom_xss_clean(app_page)
    assert_no_runtime_errors(app_page)


@pytest.mark.live
def test_t4_live_profile_torvalds(app_page: Page, static_server_url: str) -> None:
    open_app(app_page, static_server_url)
    submit_profile(
        app_page,
        "https://github.com/torvalds",
        token=_optional_live_token(),
        expect_state="success",
        timeout=25000,
    )

    assert app_page.locator(S.PROFILE_SECTION).is_visible()
    assert "torvalds" in app_page.locator(S.PROFILE_HANDLE).inner_text().lower()
    assert get_repo_count_number(app_page) > 0
    assert "linux" in app_page.locator(S.REPO_TABLE_BODY).inner_text().lower()
    lang_opts = get_select_options(app_page, S.LANGUAGE_FILTER)
    assert any(
        o["value"].lower() == "c" or o["label"].lower() == "c" or o["label"].lower().startswith("c (")
        for o in lang_opts
    )
    assert_dom_xss_clean(app_page)
    assert_no_runtime_errors(app_page)


@pytest.mark.live
def test_t4_live_profile_octocat(app_page: Page, static_server_url: str) -> None:
    open_app(app_page, static_server_url)
    submit_profile(
        app_page,
        "octocat",
        token=_optional_live_token(),
        expect_state="success",
        timeout=25000,
    )

    assert app_page.locator(S.PROFILE_SECTION).is_visible()
    assert "octocat" in app_page.locator(S.PROFILE_HANDLE).inner_text().lower()
    assert get_repo_count_number(app_page) > 0
    assert get_repo_items(app_page).count() > 0
    assert_dom_xss_clean(app_page)
    assert_no_runtime_errors(app_page)


@pytest.mark.live
def test_t4_live_need_discovery_and_lazy_drawer_htl2910(
    app_page: Page, static_server_url: str
) -> None:
    open_app(app_page, static_server_url)
    submit_profile(
        app_page,
        "HTL2910",
        token=_optional_live_token(),
        expect_state="success",
        timeout=25000,
    )

    for sel in (S.NEED_LEARNING, S.NEED_USE, S.NEED_FORK):
        chip = app_page.locator(sel)
        assert chip.is_visible(), f"Expected need chip {sel} to be visible"
        chip.click()
        assert get_repo_count_number(app_page) == get_repo_items(app_page).count()

    app_page.locator(S.NEED_ALL).click()
    assert get_repo_items(app_page).count() > 0
    assert get_repo_count_number(app_page) == get_repo_items(app_page).count()
    open_repo_drawer(app_page, index=0, timeout=15000)
    app_page.wait_for_function(
        """(sel) => (document.querySelector(sel)?.innerText || '').trim().length > 0""",
        arg=S.DRAWER_README,
        timeout=15000,
    )
    assert is_drawer_visible(app_page)
    close_repo_drawer(app_page)
    assert not is_drawer_visible(app_page)
    assert_no_runtime_errors(app_page, allow_network_status_noise=True)


@pytest.mark.live
def test_t4_live_deep_link_query_param_htl2910(
    app_page: Page, static_server_url: str
) -> None:
    open_app(app_page, static_server_url, query="user=HTL2910")
    wait_for_status(app_page, "success", timeout=25000)

    assert app_page.locator(S.PROFILE_SECTION).is_visible()
    assert "htl2910" in app_page.locator(S.PROFILE_HANDLE).inner_text().lower()
    assert get_repo_count_number(app_page) > 0
    assert_dom_xss_clean(app_page)
    assert_no_runtime_errors(app_page)

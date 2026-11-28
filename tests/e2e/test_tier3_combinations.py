from __future__ import annotations

import copy
import time

from playwright.sync_api import Page

from helpers import (
    S,
    assert_dom_xss_clean,
    assert_no_bad_literals,
    assert_no_runtime_errors,
    block_cdns,
    close_repo_drawer,
    get_repo_count_number,
    get_repo_items,
    get_visual_state,
    install_github_routes,
    is_drawer_visible,
    load_fixture,
    open_app,
    open_repo_drawer,
    select_option_tolerant,
    submit_profile,
    wait_for_refresh_or_submit,
    wait_for_status,
)


def test_t3_url_input_plus_pat_plus_paginated_fetch(
    app_page: Page, static_server_url: str
) -> None:
    paged = load_fixture("paginated_user.json")
    reqs = install_github_routes(app_page, {"mega-builder": paged})
    open_app(app_page, static_server_url)

    secret = "ghp_t3_paginated_token"
    submit_profile(
        app_page,
        "https://github.com/mega-builder/repo-001",
        token=secret,
        expect_state="success",
    )

    repo_reqs = [r for r in reqs if r["path"].endswith("/repos") and r["method"] == "GET"]
    assert len(repo_reqs) >= 2
    assert all(r["headers"].get("authorization") == f"Bearer {secret}" for r in repo_reqs)
    assert get_repo_count_number(app_page) == 125
    assert get_repo_items(app_page).count() == 125
    leaked = app_page.evaluate(
        """(tok) => (
            JSON.stringify(localStorage).includes(tok) ||
            JSON.stringify(sessionStorage).includes(tok) ||
            document.cookie.includes(tok)
        )""",
        secret,
    )
    assert not leaked
    assert_no_runtime_errors(app_page)


def test_t3_need_chip_plus_domain_plus_language_plus_search_sort(
    app_page: Page, static_server_url: str
) -> None:
    normal = load_fixture("normal_user.json")
    install_github_routes(app_page, {"alex-dev-vn": normal})
    open_app(app_page, static_server_url)

    submit_profile(app_page, "alex-dev-vn", expect_state="success")

    app_page.locator(S.NEED_FORK).click()
    select_option_tolerant(app_page, S.DOMAIN_FILTER, "AI")
    select_option_tolerant(app_page, S.LANGUAGE_FILTER, "Python")
    select_option_tolerant(app_page, S.SORT_SELECT, "stars")
    app_page.locator(S.SEARCH_INPUT).fill("ocr")

    assert get_repo_items(app_page).count() == 1
    assert "vn-ocr-vision" in get_repo_items(app_page).first.inner_text()

    app_page.locator(S.NEED_ALL).click()
    select_option_tolerant(app_page, S.DOMAIN_FILTER, "all")
    select_option_tolerant(app_page, S.LANGUAGE_FILTER, "all")
    app_page.locator(S.SEARCH_INPUT).fill("")
    assert get_repo_count_number(app_page) == 8
    assert_no_runtime_errors(app_page)


def test_t3_profile_switch_resets_filters_and_updates_charts_graph(
    app_page: Page, static_server_url: str
) -> None:
    normal = load_fixture("normal_user.json")
    fork_heavy = load_fixture("fork_heavy_user.json")
    reqs = install_github_routes(
        app_page,
        {"alex-dev-vn": normal, "fork-collector": fork_heavy},
    )
    open_app(app_page, static_server_url)

    submit_profile(app_page, "alex-dev-vn", expect_state="success")
    select_option_tolerant(app_page, S.LANGUAGE_FILTER, "Python")
    open_repo_drawer(app_page, "vn-ocr-vision")
    assert is_drawer_visible(app_page)

    submit_profile(
        app_page,
        "fork-collector",
        expect_state="success",
        captured_requests=reqs,
        min_new_requests=2,
    )

    assert "fork-collector" in app_page.locator(S.PROFILE_HANDLE).inner_text().lower()
    table_text = app_page.locator(S.REPO_TABLE_BODY).inner_text()
    assert "vn-ocr-vision" not in table_text
    assert "torch-sparse-ops" in table_text
    for sel in (S.DOMAIN_CHART, S.LANGUAGE_CHART, S.KNOWLEDGE_GRAPH):
        st = get_visual_state(app_page, sel)
        assert st["exists"]
    assert_no_runtime_errors(app_page)


def test_t3_deep_link_query_param_autoload_plus_filter_and_inspect(
    app_page: Page, static_server_url: str
) -> None:
    normal = load_fixture("normal_user.json")
    reqs = install_github_routes(app_page, {"alex-dev-vn": normal})

    open_app(app_page, static_server_url, query="user=alex-dev-vn")
    wait_for_status(app_page, "success")

    assert any(r["path"] == "/users/alex-dev-vn" for r in reqs)
    assert app_page.locator(S.PROFILE_SECTION).is_visible()

    app_page.locator(S.NEED_LEARNING).click()
    assert get_repo_items(app_page).count() >= 1
    open_repo_drawer(app_page, "awesome-system-design-vn")
    app_page.wait_for_function(
        """(sel) => (document.querySelector(sel)?.innerText || '').includes('Awesome System Design VN')""",
        arg=S.DRAWER_README,
        timeout=10000,
    )
    close_repo_drawer(app_page)
    assert not is_drawer_visible(app_page)
    assert_no_runtime_errors(app_page)


def test_t3_error_recovery_404_then_valid_profile(
    app_page: Page, static_server_url: str
) -> None:
    normal = load_fixture("normal_user.json")
    install_github_routes(app_page, {"alex-dev-vn": normal})
    open_app(app_page, static_server_url)

    err_txt = submit_profile(app_page, "missing-user-404", expect_state="error")
    assert err_txt

    submit_profile(app_page, "alex-dev-vn", expect_state="success")
    assert app_page.locator(S.PROFILE_SECTION).is_visible()
    assert get_repo_items(app_page).count() == 8
    assert_no_runtime_errors(app_page, allow_network_status_noise=True)


def test_t3_rate_limit_403_recovery_via_pat_and_refresh(
    app_page: Page, static_server_url: str, errors_fixture: dict
) -> None:
    normal = load_fixture("normal_user.json")
    err_403 = copy.deepcopy(errors_fixture["403_rate_limit"])
    err_403["headers"]["X-RateLimit-Reset"] = str(int(time.time()) + 1800)

    mutable_scenarios: dict = {"alex-dev-vn": {"error": err_403}}
    reqs = install_github_routes(
        app_page,
        mutable_scenarios,
        pat_validator=lambda tok: tok == "ghp_recovery_pat",
    )
    open_app(app_page, static_server_url)

    submit_profile(app_page, "alex-dev-vn", expect_state="error")

    mutable_scenarios["alex-dev-vn"] = normal
    app_page.locator(S.TOKEN_INPUT).fill("ghp_recovery_pat")
    wait_for_refresh_or_submit(
        app_page,
        lambda: app_page.locator(S.REFRESH_BTN).click(),
        expect_state="success",
        captured_requests=reqs,
        min_new_requests=2,
    )

    assert any(
        r["headers"].get("authorization") == "Bearer ghp_recovery_pat"
        for r in reqs
        if r["method"] == "GET"
    )
    assert get_repo_items(app_page).count() == 8
    assert_no_runtime_errors(app_page, allow_network_status_noise=True)


def test_t3_xss_payload_profile_plus_filtering_plus_drawer_plus_offline_cdn(
    app_page: Page, static_server_url: str
) -> None:
    xss = load_fixture("xss_payload_user.json")
    block_cdns(app_page)
    install_github_routes(app_page, {"xss-audit-target": xss})
    open_app(app_page, static_server_url)

    submit_profile(app_page, "xss-audit-target", expect_state="success")
    app_page.locator(S.SEARCH_INPUT).fill("repo-one")
    assert get_repo_items(app_page).count() == 1

    open_repo_drawer(app_page, "repo-one")
    app_page.wait_for_function(
        """(sel) => (document.querySelector(sel)?.innerText || '').includes('window.__xss=1')""",
        arg=S.DRAWER_README,
        timeout=10000,
    )
    assert_dom_xss_clean(app_page)
    assert_no_runtime_errors(app_page, allow_network_status_noise=True)


def test_t3_cache_hit_plus_origin_filter_plus_lazy_readme(
    app_page: Page, static_server_url: str
) -> None:
    fork_heavy = load_fixture("fork_heavy_user.json")
    zero = load_fixture("zero_repo_user.json")
    reqs = install_github_routes(
        app_page,
        {"fork-collector": fork_heavy, "fresh-joiner": zero},
    )
    open_app(app_page, static_server_url)

    submit_profile(app_page, "fork-collector", expect_state="success")
    submit_profile(app_page, "fresh-joiner", expect_state="success")

    before_cache_hit = len([r for r in reqs if r["method"] == "GET"])
    submit_profile(app_page, "fork-collector", expect_state="success")
    after_cache_hit = len([r for r in reqs if r["method"] == "GET"])
    assert after_cache_hit == before_cache_hit, "Expected cache hit on switch back to fork-collector"

    select_option_tolerant(app_page, S.ORIGIN_FILTER, "original")
    assert get_repo_items(app_page).count() == 3
    assert [r for r in reqs if r["path"].endswith("/readme")] == []

    open_repo_drawer(app_page, "torch-sparse-ops")
    assert any(r["path"] == "/repos/fork-collector/torch-sparse-ops/readme" for r in reqs)
    assert_no_runtime_errors(app_page)


def test_t3_mobile_viewport_need_chips_and_drawer_workflow(
    app_page: Page, static_server_url: str
) -> None:
    normal = load_fixture("normal_user.json")
    install_github_routes(app_page, {"alex-dev-vn": normal})
    app_page.set_viewport_size({"width": 390, "height": 844})
    open_app(app_page, static_server_url)

    submit_profile(app_page, "alex-dev-vn", expect_state="success")
    app_page.locator(S.NEED_USE).click()
    assert get_repo_items(app_page).count() >= 1

    open_repo_drawer(app_page, index=0)
    assert is_drawer_visible(app_page)
    close_repo_drawer(app_page)
    assert not is_drawer_visible(app_page)

    overflow = app_page.evaluate(
        "() => document.documentElement.scrollWidth - document.documentElement.clientWidth"
    )
    assert overflow <= 2, f"Mobile horizontal overflow: {overflow}px"
    assert_no_runtime_errors(app_page, allow_network_status_noise=True)


def test_t3_zero_repo_to_org_account_switch(
    app_page: Page, static_server_url: str
) -> None:
    zero = load_fixture("zero_repo_user.json")
    org = load_fixture("org_user.json")
    reqs = install_github_routes(app_page, {"fresh-joiner": zero, "acme-open-labs": org})
    open_app(app_page, static_server_url)

    submit_profile(app_page, "fresh-joiner", expect_state="success")
    assert get_repo_count_number(app_page) == 0
    assert get_repo_items(app_page).count() == 0

    submit_profile(
        app_page,
        "acme-open-labs",
        expect_state="success",
        captured_requests=reqs,
        min_new_requests=2,
    )
    assert "Acme Open Labs" in app_page.locator(S.PROFILE_NAME).inner_text()
    assert get_repo_count_number(app_page) == 4
    assert get_repo_items(app_page).count() == 4
    assert_no_bad_literals(app_page.locator(S.PROFILE_SECTION).inner_text())
    assert_no_runtime_errors(app_page)
